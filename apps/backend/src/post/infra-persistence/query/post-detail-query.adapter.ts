import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import type {
  PostDetailQueryPort,
  PostDetailRow,
} from '../../application/outbound/post-detail-query.port';

@Injectable()
export class PostDetailQueryAdapter implements PostDetailQueryPort {
  constructor(private readonly db: Database) {}
  async findById(postId: string, viewerId: string) {
    // 각 컬렉션을 따로 집계해 한 스냅샷에서 첨부와 반응 수의 곱집합을 피한다.
    const result = await this.db.client.execute<PostDetailRow>(sql`
      SELECT p.id, p.content, p.created_at AS "createdAt",
        jsonb_build_object(
          'id', p.user_id, 'nickname', a.nickname, 'profileImageUrl', a.profile_image_url
        ) AS author,
        a.profile_image_object_keys[1] AS "profileKey",
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) ORDER BY i.sort_order, i.id)
          FROM post_topics pt
          LEFT JOIN interests i ON i.id = pt.interest_id
          WHERE pt.post_id = p.id
        ), '[]') AS topics,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', m.id, 'mediaType', u.media_type, 'width', u.width, 'height', u.height,
            'durationMs', u.duration_ms, 'objectKey', u.object_key, 'thumbnailObjectKey', u.thumbnail_object_key
          ) ORDER BY m.sort_order)
          FROM post_media m
          LEFT JOIN media_uploads u ON u.id = m.media_upload_id
            AND u.user_id = p.user_id AND u.status = 'ATTACHED'
          WHERE m.post_id = p.id
        ), '[]') AS media,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', t.id, 'productVariantId', t.product_variant_id, 'brandId', b.id,
            'brandName', t.brand_name, 'productName', t.product_name, 'variantName', t.variant_name,
            'placement', CASE WHEN t.post_media_id IS NOT NULL THEN
              jsonb_build_object('postMediaId', t.post_media_id, 'x', t.x, 'y', t.y)
            END
          ) ORDER BY t.sort_order)
          FROM post_product_tags t
          LEFT JOIN product_variants v ON v.id = t.product_variant_id
          LEFT JOIN products pr ON pr.id = v.product_id
          LEFT JOIN brands b ON b.id = pr.brand_id
          WHERE t.post_id = p.id
        ), '[]') AS "productTags",
        (SELECT count(*)::int FROM post_likes WHERE post_id = p.id) AS "likeCount",
        (SELECT count(*)::int FROM post_comments pc JOIN users cu ON cu.id=pc.user_id WHERE pc.deleted_at IS NULL AND pc.post_id = p.id) AS "commentCount",
        jsonb_build_object(
          'isAuthor', p.user_id = ${viewerId},
          'hasLiked', EXISTS(SELECT FROM post_likes WHERE post_id = p.id AND user_id = ${viewerId}),
          'hasBookmarked', EXISTS(SELECT FROM post_bookmarks WHERE user_id = ${viewerId} AND post_id = p.id),
          'isFollowingAuthor', EXISTS(
            SELECT FROM user_follows WHERE follower_id = ${viewerId} AND followee_id = p.user_id
          )
        ) AS viewer
      FROM posts p
      JOIN users a ON a.id = p.user_id
      WHERE p.id = ${postId} AND p.deleted_at IS NULL
    `);
    return result.rows[0] ?? null;
  }
}
