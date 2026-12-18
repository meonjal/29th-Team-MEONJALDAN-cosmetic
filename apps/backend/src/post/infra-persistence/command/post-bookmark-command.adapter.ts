import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq } from 'drizzle-orm';
import {
  lockReferences,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { posts, postBookmarks } from '../../../app/schema';
import type { PostBookmarkCommandPort } from '../../application/outbound/post-bookmark-command.port';
import { PostError } from '../../domain/post';

@Injectable()
export class PostBookmarkCommandAdapter implements PostBookmarkCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async add(userId: string, postId: string) {
    await requireUser(this.host.tx, userId);
    if (!(await lockReferences(this.host.tx, posts, [postId])))
      throw new PostError('POST_NOT_FOUND', '게시글을 찾을 수 없습니다.');
    await this.host.tx
      .insert(postBookmarks)
      .values({ userId, postId })
      .onConflictDoNothing({
        target: [postBookmarks.userId, postBookmarks.postId],
      });
  }

  async remove(userId: string, postId: string) {
    await this.host.tx
      .delete(postBookmarks)
      .where(
        and(eq(postBookmarks.userId, userId), eq(postBookmarks.postId, postId)),
      );
  }
}
