import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';
import {
  posts,
  notificationSettings as settings,
  inAppNotifications as notifications,
} from '../../app/schema';
import type { Settings } from '../domain/notification-settings';

export const settingsColumns = {
  version: settings.version,
  inAppEnabled: settings.inAppEnabled,
  postLikeEnabled: settings.postLikeEnabled,
  postCommentEnabled: settings.postCommentEnabled,
  newFollowerEnabled: settings.newFollowerEnabled,
  followedUserPostEnabled: settings.followedUserPostEnabled,
};
export function requireSettings(row: Settings | undefined) {
  if (!row) throw new Error('회원의 알림 설정이 누락되었습니다.');
  return row;
}
export const cutoff = sql`now()::timestamptz(3) - interval '720 hours'`;
export function visibleTo(userId: string) {
  return and(
    eq(notifications.recipientUserId, userId),
    gt(notifications.createdAt, cutoff),
    or(
      isNull(notifications.postId),
      sql`EXISTS (
        SELECT FROM ${posts}
        WHERE ${posts.id} = ${notifications.postId} AND ${posts.deletedAt} IS NULL
      )`,
    ),
  );
}
