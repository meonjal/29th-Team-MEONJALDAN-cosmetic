import { AdminRequestLimit } from './admin-request-limit';
it('정규화한 계정과 접속 IP가 모두 같을 때만 40회 제한을 공유한다', () => {
  const limit = new AdminRequestLimit();
  for (let i = 0; i < 40; i++)
    expect(limit.accept('proxy', 'Alice', 0)).toBe(true);
  expect(limit.accept('proxy', ' alice ', 59999)).toBe(false);
  expect(limit.accept('proxy', 'bob', 59999)).toBe(true);
  expect(limit.accept('other', 'alice', 59999)).toBe(true);
  expect(limit.accept('proxy', 'alice', 60000)).toBe(true);
});
it('계정을 바꾸더라도 연결 IP별 총량을 제한하고 1분 후 갱신한다', () => {
  const limit = new AdminRequestLimit();
  for (let i = 0; i < 240; i++)
    expect(limit.accept('proxy', 'id' + i, 0)).toBe(true);
  expect(limit.accept('proxy', 'new', 59999)).toBe(false);
  expect(limit.accept('proxy', 'new', 60000)).toBe(true);
});
