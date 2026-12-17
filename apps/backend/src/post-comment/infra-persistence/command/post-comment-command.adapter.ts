import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { postComments } from '../../../app/schema';
import type { PostCommentCommandPort } from '../../application/outbound/post-comment-command.port';
import { type PostComment, PostCommentError } from '../../domain/post-comment';

@Injectable()
export class PostCommentCommandAdapter implements PostCommentCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async save(comment: PostComment) {
    try {
      const [saved] = await this.host.tx
        .insert(postComments)
        .values(comment)
        .returning({ id: postComments.id, createdAt: postComments.createdAt });
      return saved;
    } catch (error) {
      if (constraintName(error, '23503') === 'post_comments_post_fk')
        throw new PostCommentError(
          'POST_NOT_FOUND',
          '게시글을 찾을 수 없습니다.',
        );
      throw error;
    }
  }
}
