import { and, eq, isNull, sql } from 'drizzle-orm';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  lockPublicPost,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { posts, postComments } from '../../../app/schema';
import type { PostCommentCommandPort } from '../../application/outbound/post-comment-command.port';
import { type PostComment, PostCommentError } from '../../domain/post-comment';

@Injectable()
export class PostCommentCommandAdapter implements PostCommentCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async save(comment: PostComment) {
    await requireUser(this.host.tx, comment.userId);
    if (!(await lockPublicPost(this.host.tx, comment.postId)))
      throw new PostCommentError(
        'POST_NOT_FOUND',
        '게시글을 찾을 수 없습니다.',
      );
    const [saved] = await this.host.tx
      .insert(postComments)
      .values(comment)
      .returning({ id: postComments.id, createdAt: postComments.createdAt });
    return saved;
  }

  async lock(postId: string, commentId: string, userId: string) {
    const tx = this.host.tx;
    await requireUser(tx, userId);
    const [post] = await tx
      .select({ postAuthorId: posts.userId })
      .from(posts)
      .where(and(eq(posts.id, postId), isNull(posts.deletedAt)))
      .for('share');
    if (!post)
      throw new PostCommentError(
        'POST_NOT_FOUND',
        '게시글을 찾을 수 없습니다.',
      );
    const [comment] = await tx
      .select({
        userId: postComments.userId,
        content: postComments.content,
        version: postComments.version,
        updatedAt: postComments.updatedAt,
      })
      .from(postComments)
      .where(
        and(eq(postComments.id, commentId), eq(postComments.postId, postId)),
      )
      .for('update');
    return comment ? { ...comment, ...post } : undefined;
  }
  async edit(id: string, content: string) {
    const [result] = await this.host.tx
      .update(postComments)
      .set({
        content,
        version: sql`${postComments.version}+1`,
        updatedAt: sql`statement_timestamp()`,
      })
      .where(eq(postComments.id, id))
      .returning({
        version: postComments.version,
        editedAt: postComments.updatedAt,
      });
    return result;
  }
  async erase(id: string) {
    const now = sql`statement_timestamp()`;
    await this.host.tx
      .update(postComments)
      .set({ content: null, deletedAt: now, updatedAt: now })
      .where(eq(postComments.id, id));
  }
}
