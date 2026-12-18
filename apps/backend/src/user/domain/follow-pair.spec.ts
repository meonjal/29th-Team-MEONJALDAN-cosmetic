import { FollowPair, SelfFollowNotAllowed } from './follow-pair';

const a = 'abcdef01-2345-4000-8000-000000000000';
const b = 'abcdef01-2345-4000-8000-000000000001';

it('마지막 자리만 다른 회원도 구별하고 방향을 유지한다', () => {
  expect(FollowPair.create(a.toUpperCase(), b.toUpperCase())).toEqual({
    followerId: a,
    followeeId: b,
  });
  expect(FollowPair.create(b, a)).toEqual({ followerId: b, followeeId: a });
});

it('UUID 표기가 달라도 자신을 대상으로 지정할 수 없다', () => {
  expect(() => FollowPair.create(a, a.toUpperCase())).toThrow(
    SelfFollowNotAllowed,
  );
});
