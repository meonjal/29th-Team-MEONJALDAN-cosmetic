import { Injectable } from '@nestjs/common';
import type {
  NotificationInboxUseCase,
  Position,
} from './inbound/notification.usecase';
import type { SettingsPatch } from '../domain/notification-settings';
import { NotificationTx } from './notification.tx';
import { NotificationQueryPort } from './outbound/notification-query.port';

@Injectable()
export class NotificationInboxService implements NotificationInboxUseCase {
  constructor(
    private readonly query: NotificationQueryPort,
    private readonly tx: NotificationTx,
  ) {}
  settings(userId: string) {
    return this.query.settings(userId);
  }
  update(userId: string, patch: SettingsPatch) {
    return this.tx.update(userId, patch);
  }
  read(userId: string, id: string) {
    return this.tx.read(userId, id);
  }
  list(userId: string, limit: number, after?: Position) {
    return this.query.list(userId, limit, after);
  }
  unread(userId: string) {
    return this.query.unread(userId);
  }
}
