import { ActivityNotificationUseCase } from '../../in-app-notification/application';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  LikePostCommand,
  LikePostUseCase,
} from './inbound/like-post.usecase';
import { PostLikeCommandPort } from './outbound/post-like-command.port';

@Injectable()
export class PostLikeTx implements LikePostUseCase {
  constructor(
    private readonly notifications: ActivityNotificationUseCase,
    private readonly likes: PostLikeCommandPort,
  ) {}

  @Transactional()
  async like({ postId, userId }: LikePostCommand) {
    if (await this.likes.add(postId, userId))
      await this.notifications.record({
        type: 'POST_LIKED',
        actorUserId: userId,
        postId,
      });
  }

  @Transactional()
  async unlike({ postId, userId }: LikePostCommand) {
    if (await this.likes.remove(postId, userId))
      await this.notifications.withdraw({
        type: 'POST_LIKED',
        actorUserId: userId,
        postId,
      });
  }
}
