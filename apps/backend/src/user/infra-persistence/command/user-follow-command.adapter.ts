import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { userFollows } from '../../../app/schema';
import {
  FollowerNotFound,
  FollowTargetNotFound,
} from '../../application/inbound/user.errors';
import type { UserFollowCommandPort } from '../../application/outbound/user-follow-command.port';
import type { FollowPair } from '../../domain/follow-pair';

@Injectable()
export class UserFollowCommandAdapter implements UserFollowCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async add({ followerId, followeeId }: FollowPair) {
    try {
      const rows = await this.host.tx
        .insert(userFollows)
        .values({ followerId, followeeId })
        .onConflictDoNothing({
          target: [userFollows.followerId, userFollows.followeeId],
        })
        .returning({ id: userFollows.followerId });
      return rows.length > 0;
    } catch (error) {
      switch (constraintName(error, '23503')) {
        case 'user_follows_followee_fk':
          throw new FollowTargetNotFound();
        case 'user_follows_follower_fk':
          throw new FollowerNotFound();
        default:
          throw error;
      }
    }
  }

  async remove({ followerId, followeeId }: FollowPair) {
    const rows = await this.host.tx
      .delete(userFollows)
      .where(
        and(
          eq(userFollows.followerId, followerId),
          eq(userFollows.followeeId, followeeId),
        ),
      )
      .returning({ id: userFollows.followerId });
    return rows.length > 0;
  }
}
