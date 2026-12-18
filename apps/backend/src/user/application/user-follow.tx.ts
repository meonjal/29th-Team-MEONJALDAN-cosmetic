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
  constructor(private readonly follows: UserFollowCommandPort) {}

  @Transactional()
  async follow({ userId, targetUserId }: FollowUserCommand) {
    await this.follows.add(FollowPair.create(userId, targetUserId));
  }

  @Transactional()
  async unfollow({ userId, targetUserId }: FollowUserCommand) {
    await this.follows.remove(FollowPair.create(userId, targetUserId));
  }
}
