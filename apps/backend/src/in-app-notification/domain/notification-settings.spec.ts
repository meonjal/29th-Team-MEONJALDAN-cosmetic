import {
  InvalidSettings,
  NotificationSettings,
  SettingsConflict,
} from './notification-settings';

it('전체 OFF 중에도 개별 선택을 보존하고 다시 켰을 때 변경 사항을 유지한다', () => {
  const initial = NotificationSettings.initial();
  const off = NotificationSettings.change(initial, {
    version: 1,
    inAppEnabled: false,
  });
  const edited = NotificationSettings.change(off, {
    version: 2,
    postCommentEnabled: false,
  });
  expect(
    NotificationSettings.change(edited, { version: 3, inAppEnabled: true }),
  ).toEqual({ ...initial, version: 4, postCommentEnabled: false });
  expect(initial.version).toBe(1);
});
it('같은 값의 재저장에는 버전을 올리지 않고 오래된 버전과 빈 변경은 거절한다', () => {
  const current = NotificationSettings.initial();
  expect(
    NotificationSettings.change(current, {
      version: 1,
      newFollowerEnabled: true,
    }),
  ).toBe(current);
  expect(() =>
    NotificationSettings.change(current, {
      version: 2,
      newFollowerEnabled: true,
    }),
  ).toThrow(SettingsConflict);
  expect(() => NotificationSettings.change(current, { version: 1 })).toThrow(
    InvalidSettings,
  );
});
