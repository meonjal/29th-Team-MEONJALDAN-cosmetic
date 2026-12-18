import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { postLikes } from '../../../app/schema';
import type { PostLikeCommandPort } from '../../application/outbound/post-like-command.port';
import { PostError } from '../../domain/post';

@Injectable()
export class PostLikeCommandAdapter implements PostLikeCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async add(postId: string, userId: string) {
    try {
      const rows = await this.host.tx
        .insert(postLikes)
        .values({ postId, userId })
        .onConflictDoNothing({ target: [postLikes.postId, postLikes.userId] })
        .returning({ id: postLikes.postId });
      return rows.length > 0;
    } catch (error) {
      if (constraintName(error, '23503') === 'post_likes_post_fk')
        throw new PostError('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.');
      throw error;
    }
  }

  async remove(postId: string, userId: string) {
    const rows = await this.host.tx
      .delete(postLikes)
      .where(and(eq(postLikes.postId, postId), eq(postLikes.userId, userId)))
      .returning({ id: postLikes.postId });
    return rows.length > 0;
  }
}
