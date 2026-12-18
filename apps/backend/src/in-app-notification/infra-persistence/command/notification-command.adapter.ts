import { Injectable, Logger } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { and, eq, sql } from 'drizzle-orm';
import {
  lockPublicPost,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import {
  notificationSettings as settings,
  inAppNotifications as notifications,
  posts,
  postComments,
  users,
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
    await requireUser(this.host.tx, userId);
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
    if (postId !== null && !(await lockPublicPost(this.host.tx, postId)))
      throw new Error('알림 활동의 참조가 올바르지 않습니다.');
    const candidates =
      type === 'NEW_FOLLOWER'
        ? sql`SELECT ${activity.recipientUserId}::uuid AS recipient`
        : type === 'FOLLOWED_USER_POST_PUBLISHED'
          ? sql`SELECT follower_id AS recipient FROM ${userFollows} WHERE followee_id=${actorUserId}`
          : sql`SELECT user_id AS recipient FROM ${posts} WHERE id=${postId}`;
    const source =
      type === 'POST_COMMENTED'
        ? sql`EXISTS (SELECT FROM ${postComments} WHERE deleted_at IS NULL AND id=${commentId} AND post_id=${postId} AND user_id=${actorUserId})`
        : type === 'FOLLOWED_USER_POST_PUBLISHED'
          ? sql`EXISTS (SELECT FROM ${posts} WHERE id=${postId} AND user_id=${actorUserId})`
          : sql`TRUE`;
    // Validate and fan out from one snapshot, even for a post with many followers.
    const {
      rows: [result],
    } = await this.host.tx.execute<{ valid: boolean; missing: number }>(sql`
      WITH source AS (
        SELECT EXISTS (SELECT FROM ${users} WHERE id=${actorUserId}) AND ${source} AS valid
      ), candidates AS (${candidates}), recipients AS (
        SELECT recipient, ${users.id} IS NULL OR ${settings.userId} IS NULL AS missing,
               ${settings.inAppEnabled} AND ${settings[switchFor[type]]} AS enabled
        FROM candidates LEFT JOIN ${users} ON ${users.id}=recipient
        LEFT JOIN ${settings} ON ${settings.userId}=recipient
        WHERE recipient<>${actorUserId}
      ), saved AS (
        INSERT INTO ${notifications} (recipient_user_id,actor_user_id,type,post_id,comment_id)
        SELECT recipient,${actorUserId}::uuid,${type},${postId}::uuid,${commentId}::uuid
        FROM recipients,source WHERE valid AND NOT missing AND enabled
        ON CONFLICT DO NOTHING
      )
      SELECT valid,(SELECT count(*)::int FROM recipients WHERE missing) AS missing FROM source`);
    if (!result.valid) throw new Error('알림 활동의 참조가 올바르지 않습니다.');
    if (result.missing)
      Logger.error(
        `알림 수신 회원 또는 설정 누락 ${result.missing}건`,
        'NotificationCommandAdapter',
      );
  }
  async withdraw(activity: Withdrawal) {
    await this.host.tx
      .delete(notifications)
      .where(
        and(
          eq(notifications.type, activity.type),
          eq(notifications.actorUserId, activity.actorUserId),
          activity.type === 'POST_COMMENTED'
            ? and(
                eq(notifications.commentId, activity.commentId),
                eq(notifications.recipientUserId, activity.recipientUserId),
              )
            : undefined,
          activity.type === 'NEW_FOLLOWER'
            ? eq(notifications.recipientUserId, activity.recipientUserId)
            : eq(notifications.postId, activity.postId),
        ),
      );
  }
  async read(userId: string, id: string) {
    const target = and(visibleTo(userId), eq(notifications.id, id));
    const [item] = await this.host.tx
      .select({ postId: notifications.postId })
      .from(notifications)
      .where(target);
    if (!item) return false;
    if (
      item.postId !== null &&
      !(await lockPublicPost(this.host.tx, item.postId))
    )
      return false;

    const rows = await this.host.tx
      .update(notifications)
      .set({
        readAt: sql`coalesce(${notifications.readAt},statement_timestamp())`,
      })
      .where(target)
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
