import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import {
  inAppNotifications as n,
  notificationSettings,
  users,
} from '../../../app/schema';
import type { Position } from '../../application/inbound/notification.usecase';
import type { NotificationQueryPort } from '../../application/outbound/notification-query.port';
import {
  settingsColumns,
  requireSettings,
  visibleTo,
} from '../notification-columns';

@Injectable()
export class NotificationQueryAdapter implements NotificationQueryPort {
  constructor(private readonly db: Database) {}
  async settings(userId: string) {
    const [row] = await this.db.client
      .select(settingsColumns)
      .from(notificationSettings)
      .where(eq(notificationSettings.userId, userId));
    return requireSettings(row);
  }
  list(userId: string, limit: number, after?: Position) {
    return this.db.client
      .select({
        id: n.id,
        type: n.type,
        actorUserId: n.actorUserId,
        actorNickname: users.nickname,
        postId: n.postId,
        commentId: n.commentId,
        createdAt: n.createdAt,
        readAt: n.readAt,
      })
      .from(n)
      .innerJoin(users, eq(n.actorUserId, users.id))
      .where(
        and(
          visibleTo(userId),
          after &&
            sql`(${n.createdAt},${n.id}) < (${after.createdAt.toISOString()}::timestamptz,${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(n.createdAt), desc(n.id))
      .limit(limit);
  }
  async unread(userId: string) {
    const [row] = await this.db.client
      .select({ total: count() })
      .from(n)
      .where(and(visibleTo(userId), isNull(n.readAt)));
    return row.total;
  }
}
