import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, sql } from 'drizzle-orm';
import { type WriteAdapter } from '../../../app/persistence.module';
import {
  notificationSettings as settings,
  inAppNotifications as notifications,
  posts,
  userFollows,
} from '../../../app/schema';
import type {
  Activity,
  Withdrawal,
} from '../../application/inbound/notification.usecase';
import type { NotificationCommandPort } from '../../application/outbound/notification-command.port';
import { switchFor, type Settings } from '../../domain/notification-settings';
import {
  settingsColumns,
  requireSettings,
  visibleTo,
  cutoff,
} from '../notification-columns';

@Injectable()
export class NotificationCommandAdapter implements NotificationCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async initialize(userId: string, initial: Settings) {
    await this.host.tx.insert(settings).values({ userId, ...initial });
  }
  async lockSettings(userId: string) {
    const [row] = await this.host.tx
      .select(settingsColumns)
      .from(settings)
      .where(eq(settings.userId, userId))
      .for('update');
    return requireSettings(row);
  }
  async saveSettings(userId: string, next: Settings) {
    await this.host.tx
      .update(settings)
      .set({ ...next, updatedAt: sql`statement_timestamp()` })
      .where(eq(settings.userId, userId));
  }

  async record(activity: Activity) {
    const { type, actorUserId } = activity;
    const postId = type === 'NEW_FOLLOWER' ? null : activity.postId;
    const commentId = type === 'POST_COMMENTED' ? activity.commentId : null;
    // 수신자와 수신 설정을 같은 스냅샷에서 판정한다. 팔로워별 쿼리는 실행하지 않는다.
    const recipient =
      type === 'NEW_FOLLOWER'
        ? sql`${settings.userId} = ${activity.recipientUserId}`
        : type === 'FOLLOWED_USER_POST_PUBLISHED'
          ? sql`${settings.userId} IN (SELECT ${userFollows.followerId} FROM ${userFollows} WHERE ${userFollows.followeeId} = ${actorUserId})`
          : sql`${settings.userId} = (SELECT ${posts.userId} FROM ${posts} WHERE ${posts.id} = ${postId})`;
    await this.host.tx.execute(sql`
    INSERT INTO ${notifications} (recipient_user_id,actor_user_id,type,post_id,comment_id)
    SELECT ${settings.userId}, ${actorUserId}::uuid, ${type}, ${postId}::uuid, ${commentId}::uuid
    FROM ${settings}
    WHERE ${recipient} AND ${settings.userId} <> ${actorUserId}
      AND ${settings.inAppEnabled} AND ${settings[switchFor[type]]}
    ON CONFLICT DO NOTHING`);
  }
  async withdraw(activity: Withdrawal) {
    await this.host.tx
      .delete(notifications)
      .where(
        and(
          eq(notifications.type, activity.type),
          eq(notifications.actorUserId, activity.actorUserId),
          activity.type === 'NEW_FOLLOWER'
            ? eq(notifications.recipientUserId, activity.recipientUserId)
            : eq(notifications.postId, activity.postId),
        ),
      );
  }
  async read(userId: string, id: string) {
    const rows = await this.host.tx
      .update(notifications)
      .set({
        readAt: sql`coalesce(${notifications.readAt},statement_timestamp())`,
      })
      .where(and(visibleTo(userId), eq(notifications.id, id)))
      .returning({ id: notifications.id });
    return rows.length === 1;
  }
  async purgeExpired() {
    await this.host.tx.execute(sql`
    DELETE FROM ${notifications} WHERE id IN (
      SELECT id FROM ${notifications} WHERE created_at <= ${cutoff}
      ORDER BY created_at LIMIT 1000 FOR UPDATE SKIP LOCKED
    )`);
  }
}
