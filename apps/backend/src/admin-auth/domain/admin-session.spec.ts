import { allowedPassword, digest, newSession } from './admin-session';
it('10~128자 범위에서 아이디, 반복 문자열, 흔한 비밀번호를 거부한다', () => {
  const check = (password: string) => allowedPassword('admin.staff', password);
  expect(check('Acd3456!?')).toBe(false);
  expect(check('Acd3456!?X')).toBe(true);
  expect(check('ADMIN.STAFF')).toBe(false);
  expect(check('Password123!')).toBe(false);
  expect(check('ab'.repeat(8))).toBe(false);
  expect(check('A' + 'z'.repeat(127))).toBe(true);
  expect(check('A' + 'z'.repeat(128))).toBe(false);
});
it('세션별로 새 토큰을 만들고 DB에는 다이제스트만 사용한다', () => {
  const session = newSession();
  expect(session.token).toMatch(/^[a-f0-9]{64}$/);
  expect(session.tokenHash).toBe(digest(session.token));
  expect(session.tokenHash).not.toBe(session.token);
  expect(session.token).not.toBe(newSession().token);
});
