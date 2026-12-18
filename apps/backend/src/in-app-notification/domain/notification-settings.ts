export const notificationTypes = [
  'POST_LIKED',
  'POST_COMMENTED',
  'NEW_FOLLOWER',
  'FOLLOWED_USER_POST_PUBLISHED',
] as const;
export type InAppNotificationType = (typeof notificationTypes)[number];

export const switchFor = {
  POST_LIKED: 'postLikeEnabled',
  POST_COMMENTED: 'postCommentEnabled',
  NEW_FOLLOWER: 'newFollowerEnabled',
  FOLLOWED_USER_POST_PUBLISHED: 'followedUserPostEnabled',
} as const satisfies Record<InAppNotificationType, string>;

export type Switches = Record<
  'inAppEnabled' | (typeof switchFor)[InAppNotificationType],
  boolean
>;
export type Settings = Switches & { version: number };
export type SettingsPatch = Partial<Switches> & { version: number };
export class SettingsConflict extends Error {}
export class InvalidSettings extends Error {}
export class NotificationSettings {
  static initial(): Settings {
    return {
      version: 1,
      inAppEnabled: true,
      postLikeEnabled: true,
      postCommentEnabled: true,
      newFollowerEnabled: true,
      followedUserPostEnabled: true,
    };
  }

  static change(current: Settings, patch: SettingsPatch): Settings {
    if (current.version !== patch.version) throw new SettingsConflict();
    const next = { ...current };
    let supplied = false;
    let changed = false;
    for (const key of ['inAppEnabled', ...Object.values(switchFor)] as const) {
      const value = patch[key];
      if (value === undefined) continue;
      if (typeof value !== 'boolean') throw new InvalidSettings();
      supplied = true;
      if (value !== current[key]) changed = true;
      next[key] = value;
    }
    if (!supplied) throw new InvalidSettings();
    if (!changed) return current;
    return { ...next, version: current.version + 1 };
  }
}
