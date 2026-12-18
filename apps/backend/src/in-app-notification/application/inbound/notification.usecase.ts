import type {
  InAppNotificationType,
  Settings,
  SettingsPatch,
} from '../../domain/notification-settings';

export type Activity =
  | {
      type: 'POST_LIKED' | 'FOLLOWED_USER_POST_PUBLISHED';
      actorUserId: string;
      postId: string;
    }
  | {
      type: 'POST_COMMENTED';
      actorUserId: string;
      postId: string;
      commentId: string;
    }
  | { type: 'NEW_FOLLOWER'; actorUserId: string; recipientUserId: string };
export type Withdrawal =
  | (Extract<Activity, { type: 'POST_COMMENTED' }> & {
      recipientUserId: string;
    })
  | Extract<Activity, { type: 'NEW_FOLLOWER' }>
  | { type: 'POST_LIKED'; actorUserId: string; postId: string };

export abstract class InitializeNotificationSettingsUseCase {
  abstract initialize(userId: string): Promise<void>;
}
export abstract class ActivityNotificationUseCase {
  abstract record(activity: Activity): Promise<void>;
  abstract withdraw(activity: Withdrawal): Promise<void>;
}

export type Position = { createdAt: Date; id: string };
export type InboxItem = Position & {
  type: InAppNotificationType;
  actorUserId: string;
  actorNickname: string | null;
  postId: string | null;
  commentId: string | null;
  readAt: Date | null;
};
export class NotificationNotFound extends Error {}
export abstract class NotificationInboxUseCase {
  abstract settings(userId: string): Promise<Settings>;
  abstract update(userId: string, patch: SettingsPatch): Promise<Settings>;
  abstract list(
    userId: string,
    limit: number,
    after?: Position,
  ): Promise<InboxItem[]>;
  abstract unread(userId: string): Promise<number>;
  abstract read(userId: string, id: string): Promise<void>;
}
