import type { InboxItem, Position } from '../inbound/notification.usecase';
import type { Settings } from '../../domain/notification-settings';

export abstract class NotificationQueryPort {
  abstract settings(userId: string): Promise<Settings>;
  abstract list(
    userId: string,
    limit: number,
    after?: Position,
  ): Promise<InboxItem[]>;
  abstract unread(userId: string): Promise<number>;
}
