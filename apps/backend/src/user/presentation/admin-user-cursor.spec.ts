import { randomUUID } from 'node:crypto';
import {
  adminUserScope,
  encodeAdminUserCursor,
  decodeAdminUserCursor,
} from './admin-user-cursor';
const scope = adminUserScope({ query: 'lip' });
const userId = randomUUID();
it.each([null, '2024-02-29T14:59:59.999999Z'])(
  '가입 경계 %s 를 손실 없이 보존한다',
  (joinedAt) => {
    const value = { joinedAt, userId };
    const cursor = encodeAdminUserCursor(scope, value);
    expect(decodeAdminUserCursor(scope, cursor)).toEqual(value);
    for (const other of [
      adminUserScope({ query: 'lip', provider: 'apple' }),
      'products-v1',
    ])
      expect(() => decodeAdminUserCursor(other, cursor)).toThrow();
    expect(() => decodeAdminUserCursor(scope, cursor + '=')).toThrow();
  },
);
it.each(['2023-02-29T00:00:00.000000Z', '2026-01-01', 'not-a-date'])(
  '잘못된 커서 시각 %s을 거절한다',
  (joinedAt) => {
    expect(() =>
      decodeAdminUserCursor(
        scope,
        encodeAdminUserCursor(scope, { joinedAt, userId }),
      ),
    ).toThrow();
  },
);
