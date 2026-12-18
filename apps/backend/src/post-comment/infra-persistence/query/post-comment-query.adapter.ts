import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import type { CommentPageQuery } from '../../application/inbound/manage-post-comments.usecase';
import type {
  CommentRow,
  PostCommentQueryPort,
} from '../../application/outbound/post-comment-query.port';

@Injectable()
export class PostCommentQueryAdapter implements PostCommentQueryPort {
  constructor(private readonly db: Database) {}
  async find(query: CommentPageQuery) {
    const result = await this.db.client.execute<CommentRow>(
      commentPageSql(query),
    );
    if (!result.rows.length) return null;
    return result.rows.filter((row) => row.id);
  }
}

export function commentPageSql({
  postId,
  viewerId,
  after,
  limit,
}: CommentPageQuery) {
  return sql`
 SELECT page.* FROM posts p JOIN users owner ON owner.id=p.user_id
 LEFT JOIN LATERAL (
 SELECT c.id,c.content,c.version,c.created_at AS "createdAt",
 CASE WHEN c.version>1 THEN c.updated_at END AS "editedAt",
 to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
 jsonb_build_object('id',u.id,'nickname',u.nickname,'profileImageUrl',u.profile_image_url,'isPostAuthor',c.user_id=p.user_id) AS author,
 u.profile_image_object_keys[1] AS "profileKey",
 jsonb_build_object('isAuthor',c.user_id=${viewerId}) AS viewer
 FROM post_comments c JOIN users u ON u.id=c.user_id
 WHERE c.post_id=p.id AND c.deleted_at IS NULL
 ${after ? sql`AND (c.created_at,c.id) > (${after.at}::timestamptz,${after.id}::uuid)` : sql``}
 ORDER BY c.created_at,c.id LIMIT ${limit + 1}
 ) page ON true WHERE p.id=${postId} AND p.deleted_at IS NULL
 ORDER BY page."createdAt",page.id`;
}
