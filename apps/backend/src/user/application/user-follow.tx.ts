import { ActivityNotificationUseCase } from '../../in-app-notification/application';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { FollowPair } from '../domain/follow-pair';
import type {
  FollowUserCommand,
  UserFollowUseCase,
} from './inbound/follow-user.usecase';
import { UserFollowCommandPort } from './outbound/user-follow-command.port';

@Injectable()
export class UserFollowTx implements UserFollowUseCase {
  constructor(
    private readonly notifications: ActivityNotificationUseCase,
    private readonly follows: UserFollowCommandPort,
  ) {}

  @Transactional()
  async follow({ userId, targetUserId }: FollowUserCommand) {
    const pair = FollowPair.create(userId, targetUserId);
    if (await this.follows.add(pair))
      await this.notifications.record({
        type: 'NEW_FOLLOWER',
        actorUserId: pair.followerId,
        recipientUserId: pair.followeeId,
      });
  }

  @Transactional()
  async unfollow({ userId, targetUserId }: FollowUserCommand) {
    const pair = FollowPair.create(userId, targetUserId);
    if (await this.follows.remove(pair))
      await this.notifications.withdraw({
        type: 'NEW_FOLLOWER',
        actorUserId: pair.followerId,
        recipientUserId: pair.followeeId,
      });
  }
}
