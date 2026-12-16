import { Admin } from './admin';
const account = () => Admin.create('Alice', '운영자', 'hash');
it('실패 네 번 후 성공하면 카운터가 초기화된다', () => {
  const a = account();
  for (let i = 0; i < 4; i++) a.login(false);
  expect(a.login(true)).toBe('SUCCESS');
  expect(a.view.failedLoginCount).toBe(0);
  expect(a.view.loginId).toBe('alice');
  expect(a.view).not.toHaveProperty('passwordHash');
});
it('다섯 번째 실패부터 수동 해제 전까지 잠기며 정지 계정과 구별한다', () => {
  const a = account();
  for (let i = 0; i < 4; i++) expect(a.login(false)).toBe('INVALID_PASSWORD');
  expect(a.login(false)).toBe('LOCK_TRIGGERED');
  expect(a.login(true)).toBe('ACCOUNT_LOCKED');
  expect(a.view.failedLoginCount).toBe(5);
  expect(() => a.transition('enable')).toThrow();
  a.transition('unlock');
  expect(a.login(true)).toBe('SUCCESS');
  a.transition('disable');
  expect(() => a.transition('unlock')).toThrow();
  expect(a.login(true)).toBe('ACCOUNT_DISABLED');
  a.transition('enable');
  expect(a.view.status).toBe('ACTIVE');
});
it('비밀번호 초기화로 잠금이나 정지를 해제하지 않는다', () => {
  const admin = account();
  for (let i = 0; i < 5; i++) admin.login(false);
  admin.replacePassword('temporary', true);
  expect(admin.view).toMatchObject({
    status: 'LOCKED',
    failedLoginCount: 5,
    mustChangePassword: true,
  });
  expect(admin.login(true)).toBe('ACCOUNT_LOCKED');
  admin.transition('unlock');
  expect(admin.view).toMatchObject({
    status: 'ACTIVE',
    failedLoginCount: 0,
    mustChangePassword: true,
  });
  admin.transition('disable');
  admin.replacePassword('new', true);
  expect(admin.login(true)).toBe('ACCOUNT_DISABLED');
});
