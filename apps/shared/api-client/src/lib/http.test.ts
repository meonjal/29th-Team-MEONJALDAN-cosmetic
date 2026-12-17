import { afterEach, expect, it, vi } from 'vitest';
import { listInterests } from '../generated/api';
import { http } from './http';

afterEach(() => vi.unstubAllGlobals());

it('생성 클라이언트는 성공 본문의 data를 전달한다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json({
        data: [],
        pagination: { offset: 0, limit: 10, total: 0 },
      }),
    ),
  );
  await expect(listInterests()).resolves.toEqual({
    data: [],
    pagination: { offset: 0, limit: 10, total: 0 },
  });
});

it('오류 본문과 상태는 ApiError를 통해 전달한다', async () => {
  const error = {
    code: 'VALIDATION_FAILED',
    message: '입력값을 확인하세요.',
    fields: { name: ['이름이 필요합니다.'] },
  };
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { error },
          { status: 400, headers: { 'X-Request-Id': 'test' } },
        ),
      ),
  );
  await expect(listInterests()).rejects.toMatchObject({
    name: 'ApiError',
    status: 400,
    body: { error },
    requestId: 'test',
  });
});

it('204 응답은 undefined로 처리한다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
  );
  await expect(http('/example')).resolves.toBeUndefined();
});

it('브라우저 쿠키와 변경 요청용 CSRF 헤더를 전달한다', async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  await http('/api/users/logout', { method: 'POST' });
  const [, init] = send.mock.calls[0];
  expect(init.credentials).toBe('include');
  expect(init.headers.get('X-CSRF-Protection')).toBe('1');
});
