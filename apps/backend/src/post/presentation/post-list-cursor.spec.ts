import { encodePostCursor, decodePostCursor } from './post-list-cursor';
const postId = '22334455-4444-4111-8111-999999999999';
const scope = { kind: 'TOPIC', id: postId } as const;
const position = { at: '2026-12-18T01:02:03.000001Z', postId };
it('시각의 마이크로초와 마지막 글 ID를 유지한다', () => {
  const cursor = encodePostCursor(scope, position);
  expect(decodePostCursor(scope, cursor)).toEqual(position);
  expect(() =>
    decodePostCursor({ kind: 'BRAND', id: postId }, cursor),
  ).toThrow();
  expect(() => decodePostCursor(scope, cursor + '=')).toThrow();
});
it.each([
  '2026-02-31T01:02:03.000001Z',
  '2026-12-18T01:02:03.000Z',
  '0000-01-01T00:00:00.000000Z',
  'invalid',
])('잘못된 위치 시각 %s 거절', (at) => {
  expect(() =>
    decodePostCursor(scope, encodePostCursor(scope, { ...position, at })),
  ).toThrow();
});
