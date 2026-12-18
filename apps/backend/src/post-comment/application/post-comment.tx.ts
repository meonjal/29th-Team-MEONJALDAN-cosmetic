import { ActivityNotificationUseCase } from '../../in-app-notification/application';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { PostComment } from '../domain/post-comment';
import type {
  CreatePostCommentCommand,
  CreatePostCommentUseCase,
} from './inbound/create-post-comment.usecase';
import { PostCommentCommandPort } from './outbound/post-comment-command.port';

@Injectable()
export class PostCommentTx implements CreatePostCommentUseCase {
  constructor(
    private readonly notifications: ActivityNotificationUseCase,
    private readonly comments: PostCommentCommandPort,
  ) {}

  @Transactional()
  async create({ postId, userId, content }: CreatePostCommentCommand) {
    const saved = await this.comments.save(
      PostComment.create(postId, userId, content),
    );
    await this.notifications.record({
      type: 'POST_COMMENTED',
      actorUserId: userId,
      postId,
      commentId: saved.id,
    });
    return saved;
  }
}
