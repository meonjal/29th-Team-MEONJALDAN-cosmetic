import { Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import type { PostListQuery, PostListScope } from '../../application';
import type {
  PostListRow,
  PostListQueryPort,
} from '../../application/outbound/post-list-query.port';

function scopeFilter(scope: PostListScope) {
  switch (scope.kind) {
    case 'AUTHOR':
      return {
        exists: sql`EXISTS (SELECT FROM users WHERE id=${scope.id})`,
        where: sql`p.user_id = ${scope.id}`,
      };
    case 'TOPIC':
      return {
        exists: sql`EXISTS (SELECT FROM interests WHERE id=${scope.id})`,
        where: sql`EXISTS (
      SELECT FROM post_topics t WHERE t.post_id = p.id AND t.interest_id = ${scope.id}
    )`,
      };
    case 'BRAND':
      return {
        exists: sql`EXISTS (SELECT FROM brands WHERE id=${scope.id})`,
        where: sql`true`,
      };
    default:
      return { exists: sql`true`, where: sql`true` };
  }
}

// 태그가 적은 브랜드는 옵션 인덱스로 후보를 모은다. 많은 브랜드는 최신순으로 글을 읽으며
// 매칭 즉시 멈춘다. 표본은 실행 경로만 결정하고 반환할 글 수를 제한하지 않는다.
function brandCandidates(brandId: string, boundary: SQL, take: number) {
  const threshold = 1024;
  return sql`
    WITH variants AS MATERIALIZED (
      SELECT v.id FROM products pr JOIN product_variants v ON v.product_id = pr.id
      WHERE pr.brand_id = ${brandId}
    ), sample AS MATERIALIZED (
      SELECT t.post_id FROM variants v
      CROSS JOIN LATERAL (
        SELECT post_id FROM post_product_tags WHERE product_variant_id = v.id LIMIT ${threshold + 1}
      ) t
      LIMIT ${threshold + 1}
    ), candidates AS MATERIALIZED (
      (SELECT p.id, p.created_at AS sort_at
       FROM (SELECT DISTINCT post_id FROM sample) s JOIN posts p ON p.id = s.post_id
       WHERE p.deleted_at IS NULL AND (SELECT count(*) FROM sample) <= ${threshold} ${boundary}
       ORDER BY p.created_at DESC NULLS LAST, p.id DESC NULLS LAST LIMIT ${take})
      UNION ALL
      (SELECT p.id, p.created_at AS sort_at FROM posts p
       WHERE p.deleted_at IS NULL AND (SELECT count(*) FROM sample) > ${threshold} ${boundary}
         AND EXISTS (
           SELECT FROM post_product_tags t
           WHERE t.post_id = p.id AND t.product_variant_id IN (SELECT id FROM variants)
           -- 최신 글별 인덱스 탐색을 전체 태그 조인으로 재작성하지 않게 한다.
           OFFSET 0
         )
       ORDER BY p.created_at DESC NULLS LAST, p.id DESC NULLS LAST LIMIT ${take})
    )`;
}

// 팔로잉이 적으면 작성자별 상위 take건만 모아도 전체 상위 take건은 모두 포함된다.
// 표본을 초과하면 관계를 자르지 않고 전체 팔로잉을 대상으로 최신순으로 탐색한다.
function followingCandidates(viewerId: string, boundary: SQL, take: number) {
  const threshold = 64;
  return sql`
    WITH sample AS MATERIALIZED (
      SELECT followee_id FROM user_follows
      WHERE follower_id=${viewerId} AND followee_id<>${viewerId}
      LIMIT ${threshold + 1}
    ), candidates AS MATERIALIZED (
      (SELECT recent.id, recent.created_at AS sort_at
       FROM sample f CROSS JOIN LATERAL (
         SELECT p.id,p.created_at FROM posts p
         WHERE p.user_id=f.followee_id AND p.deleted_at IS NULL ${boundary}
         ORDER BY p.created_at DESC NULLS LAST, p.id DESC NULLS LAST LIMIT ${take}
       ) recent
       WHERE (SELECT count(*) FROM sample)<=${threshold}
       ORDER BY recent.created_at DESC, recent.id DESC LIMIT ${take})
      UNION ALL
      (SELECT p.id,p.created_at AS sort_at FROM posts p
       WHERE (SELECT count(*) FROM sample)>${threshold}
         AND p.deleted_at IS NULL AND p.user_id<>${viewerId} ${boundary}
         -- 회원별로 관계 인덱스를 반복 조회하지 않도록 집합 포함 여부를 검사한다.
         AND (p.user_id IN (SELECT followee_id FROM user_follows WHERE follower_id=${viewerId})) IS TRUE
       ORDER BY p.created_at DESC NULLS LAST, p.id DESC NULLS LAST LIMIT ${take})
    )`;
}

// 동일 시각에 작성되거나 저장된 글은 UUID로 구분한다. DB 시각을 JS Date로 반올림하지 않는다.
export function postListSql({ scope, viewerId, limit, after }: PostListQuery) {
  const { exists, where } = scopeFilter(scope);
  const saved = scope.kind === 'BOOKMARK';
  const source = saved ? sql`post_bookmarks b` : sql`posts p`;
  const key = saved ? sql`b.post_id` : sql`p.id`;
  const time = saved ? sql`b.created_at` : sql`p.created_at`;
  const filter = saved
    ? sql`b.user_id = ${viewerId}`
    : sql`p.deleted_at IS NULL AND ${where}`;
  const boundary = after
    ? sql`AND (${time}, ${key}) < (${after.at}::timestamptz, ${after.postId}::uuid)`
    : sql.empty();
  const candidates =
    scope.kind === 'BRAND'
      ? brandCandidates(scope.id, boundary, limit + 1)
      : scope.kind === 'FOLLOWING'
        ? followingCandidates(viewerId, boundary, limit + 1)
        : sql`
    WITH candidates AS MATERIALIZED (
      SELECT ${key} AS id, ${time} AS sort_at
      FROM ${source} WHERE ${filter} ${boundary}
      ORDER BY ${time} DESC NULLS LAST, ${key} DESC NULLS LAST
      LIMIT ${limit + 1}
    )`;
  return sql`${candidates}
    SELECT COALESCE((
      SELECT jsonb_agg(item ORDER BY item.at DESC, item.id DESC)
      FROM (
        SELECT c.id, to_char(c.sort_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
        CASE WHEN p.deleted_at IS NOT NULL AND a.id IS NOT NULL THEN NULL
        ELSE (SELECT to_jsonb(summary) FROM (SELECT
          to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
          CASE WHEN a.id IS NOT NULL THEN jsonb_build_object(
            'id', a.id, 'nickname', a.nickname, 'profileImageUrl', a.profile_image_url
          ) END AS author, a.profile_image_object_keys[1] AS "profileKey",
          (SELECT coalesce(bool_and(i.id IS NOT NULL),false)
            FROM post_topics pt LEFT JOIN interests i ON i.id = pt.interest_id
            WHERE pt.post_id = c.id) AND NOT EXISTS (
              SELECT FROM post_product_tags t
              WHERE t.post_id = c.id AND t.post_media_id IS NOT NULL
                AND NOT EXISTS (
                  SELECT FROM post_media m JOIN media_uploads u ON u.id = m.media_upload_id
                  WHERE m.id = t.post_media_id AND m.post_id = c.id AND u.media_type = 'IMAGE'
                )
            ) AS "referencesValid",
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', m.id, 'mediaType', u.media_type, 'objectKey', u.object_key,
              'thumbnailObjectKey', u.thumbnail_object_key, 'width', u.width,
              'height', u.height, 'durationMs', u.duration_ms
            ) ORDER BY m.sort_order)
            FROM post_media m LEFT JOIN media_uploads u ON u.id = m.media_upload_id
              AND u.user_id = p.user_id AND u.status = 'ATTACHED'
            WHERE m.post_id = c.id
          ), '[]') AS media,
          (SELECT count(*)::int FROM post_likes WHERE post_id = c.id) AS "likeCount",
          (SELECT count(*)::int FROM post_comments pc JOIN users cu ON cu.id=pc.user_id WHERE pc.deleted_at IS NULL AND pc.post_id = c.id) AS "commentCount",
          jsonb_build_object(
            'isAuthor', p.user_id = ${viewerId},
            'hasLiked', EXISTS(SELECT FROM post_likes WHERE post_id = c.id AND user_id = ${viewerId}),
            'hasBookmarked', EXISTS(SELECT FROM post_bookmarks WHERE user_id = ${viewerId} AND post_id = c.id)
          ) AS viewer
        ) summary) END AS post
        FROM candidates c LEFT JOIN posts p ON p.id = c.id
        LEFT JOIN users a ON a.id = p.user_id
      ) item
    ), '[]') AS items WHERE ${exists}
  `;
}
@Injectable()
export class PostListQueryAdapter implements PostListQueryPort {
  constructor(private readonly db: Database) {}
  async find(query: PostListQuery) {
    const { rows } = await this.db.client.execute<{ items: PostListRow[] }>(
      postListSql(query),
    );
    return rows[0]?.items ?? null;
  }
}
