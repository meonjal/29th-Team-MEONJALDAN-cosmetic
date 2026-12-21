import { maskEmail } from './masked-email';
it.each([
  [null, null],
  ['bad', null],
  ['a@b@c', null],
  ['a@x.io', '***@x.io'],
  ['abc@x.io', 'ab***@x.io'],
  ['abcd@x.io', 'abc***@x.io'],
  ['beauty@example.com', 'bea***@example.com'],
  ['longid@privaterelay.appleid.com', 'lon***@privaterelay.appleid.com'],
])(
  '연결 계정 이메일 %s의 전체 로컬 부분을 노출하지 않는다',
  (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  },
);
