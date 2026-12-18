import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, inArray } from 'drizzle-orm';
import type { WriteAdapter } from '../../../app/persistence.module';
import { userFollows, users } from '../../../app/schema';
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
    const tx = this.host.tx;
    const members = await tx
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, [followerId, followeeId]))
      .orderBy(users.id)
      .for('share');
    if (!members.some(({ id }) => id === followerId))
      throw new FollowerNotFound();
    if (!members.some(({ id }) => id === followeeId))
      throw new FollowTargetNotFound();
    const rows = await tx
      .insert(userFollows)
      .values({ followerId, followeeId })
      .onConflictDoNothing({
        target: [userFollows.followerId, userFollows.followeeId],
      })
      .returning({ id: userFollows.followerId });
    return rows.length > 0;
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
