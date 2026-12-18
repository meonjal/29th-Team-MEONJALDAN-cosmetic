import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  lockReferences,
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
    if (!(await lockReferences(this.host.tx, posts, [comment.postId])))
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
}
