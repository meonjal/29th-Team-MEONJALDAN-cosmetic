import { decodePosition, encodePosition } from './notification-cursor';
const position = {
  id: 'ffffffff-ffff-4fff-bfff-ffffffffffff',
  createdAt: new Date('2026-01-01T00:00:00.999Z'),
};
it('같은 밀리초의 알림을 UUID로 구분한다', () => {
  expect(decodePosition(encodePosition(position))).toEqual(position);
});
it.each([
  '',
  'xx',
  encodePosition(position) + '=',
  encodePosition({ ...position, id: 'wrong' }),
  Buffer.from('invalid|' + position.id).toString('base64url'),
])('잘못된 커서를 거절한다 %s', (cursor) => {
  expect(() => decodePosition(cursor)).toThrow();
});
