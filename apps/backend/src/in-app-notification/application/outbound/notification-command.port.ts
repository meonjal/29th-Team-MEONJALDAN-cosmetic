import type { Activity, Withdrawal } from '../inbound/notification.usecase';
import type { Settings } from '../../domain/notification-settings';

export abstract class NotificationCommandPort {
  abstract initialize(userId: string, settings: Settings): Promise<void>;
  abstract lockSettings(userId: string): Promise<Settings>;
  abstract saveSettings(userId: string, settings: Settings): Promise<void>;
  abstract record(activity: Activity): Promise<void>;
  abstract withdraw(activity: Withdrawal): Promise<void>;
  abstract read(userId: string, id: string): Promise<boolean>;
  abstract purgeExpired(): Promise<void>;
}
