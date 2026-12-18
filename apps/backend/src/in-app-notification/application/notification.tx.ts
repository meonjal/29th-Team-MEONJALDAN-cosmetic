import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import {
  NotificationSettings,
  type SettingsPatch,
} from '../domain/notification-settings';
import {
  NotificationNotFound,
  type Activity,
  type Withdrawal,
  type ActivityNotificationUseCase,
  type InitializeNotificationSettingsUseCase,
} from './inbound/notification.usecase';
import { NotificationCommandPort } from './outbound/notification-command.port';

@Injectable()
export class NotificationTx
  implements ActivityNotificationUseCase, InitializeNotificationSettingsUseCase
{
  constructor(private readonly commands: NotificationCommandPort) {}
  @Transactional()
  async initialize(userId: string) {
    await this.commands.initialize(userId, NotificationSettings.initial());
  }
  @Transactional()
  async update(userId: string, patch: SettingsPatch) {
    const current = await this.commands.lockSettings(userId);
    const next = NotificationSettings.change(current, patch);
    if (next !== current) await this.commands.saveSettings(userId, next);
    return next;
  }
  @Transactional()
  async read(userId: string, id: string) {
    if (!(await this.commands.read(userId, id)))
      throw new NotificationNotFound();
  }
  @Transactional()
  async record(activity: Activity) {
    await this.commands.record(activity);
  }
  @Transactional()
  async withdraw(activity: Withdrawal) {
    await this.commands.withdraw(activity);
  }
  @Transactional()
  async purgeExpired() {
    await this.commands.purgeExpired();
  }
}
