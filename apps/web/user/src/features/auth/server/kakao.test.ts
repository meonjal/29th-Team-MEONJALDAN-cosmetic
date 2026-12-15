import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { finishKakao, startKakao } from './kakao';

const origin = 'https://cosmetic.example';
beforeEach(() => {
  vi.stubEnv('KAKAO_CLIENT_ID', 'test-client');
  vi.stubEnv('KAKAO_CLIENT_SECRET', 'test-secret');
  vi.stubEnv('KAKAO_REDIRECT_URI', origin + '/callback');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function start(form = {}, from = origin) {
  return startKakao(
    new NextRequest(origin + '/auth/kakao', {
      method: 'POST',
      headers: { Origin: from },
      body: new URLSearchParams(form),
    }),
  );
}

async function begin(form = {}) {
  const response = await start(form);
  const location = response.headers.get('location');
  const cookie = response.headers.getSetCookie()[0]?.split(';')[0];
  if (!location || !cookie) throw Error('인가 요청과 쿠키가 필요합니다.');
  const auth = new URL(location);
  const callback = new URL(origin + '/callback');
  callback.searchParams.set('state', auth.searchParams.get('state') ?? '');
  callback.searchParams.set('code', 'test-code');
  return {
    auth,
    cookie,
    callback,
    request: () =>
      new NextRequest(callback, {
        headers: { cookie },
      }),
  };
}

it('교차 출처의 로그인 시작과 필수 동의 누락을 거절한다', async () => {
  expect((await start({}, 'https://untrusted.example')).status).toBe(403);
  expect((await start({ signup: 'v1', terms: 'on' })).status).toBe(400);
});

it('state 불일치 시 인가 코드를 교환하지 않는다', async () => {
  const flow = await begin();
  flow.callback.searchParams.set('state', 'other');
  const send = vi.fn();
  vi.stubGlobal('fetch', send);
  expect((await finishKakao(flow.request())).headers.get('location')).toBe(
    origin + '/?login=failed',
  );
  expect(send).not.toHaveBeenCalled();
});

it('필수 항목만 동의한 가입은 nonce와 동의를 전달하고 서비스 세션만 설정한다', async () => {
  const flow = await begin({ signup: 'v1', terms: 'on', privacy: 'on' });
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ id_token: 'identity', access_token: 'provider-access' }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { data: { userId: 'user' } },
        {
          headers: {
            'Set-Cookie':
              'cosmetic_session=test; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600',
          },
        },
      ),
    );
  vi.stubGlobal('fetch', send);
  const response = await finishKakao(flow.request());
  const command = JSON.parse(send.mock.calls[1][1].body);
  expect(createHash('sha256').update(command.rawNonce).digest('hex')).toBe(
    flow.auth.searchParams.get('nonce'),
  );
  expect(command.signupConsent).toEqual({
    policyVersion: 'v1',
    termsAccepted: true,
    privacyAccepted: true,
    marketingOptIn: false,
  });
  expect(response.headers.get('location')).toBe(origin + '/');
  expect(response.headers.getSetCookie().join(';')).toContain(
    'cosmetic_session=test;',
  );
  expect(response.headers.getSetCookie().join(';')).not.toContain(
    'provider-access',
  );
});

it('신규 계정의 동의 요청은 가입 화면으로 보낸다', async () => {
  const flow = await begin();
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ id_token: 'id', access_token: 'access' }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: 'SIGNUP_CONSENT_REQUIRED' } },
          { status: 400 },
        ),
      ),
  );
  expect((await finishKakao(flow.request())).headers.get('location')).toBe(
    origin + '/?login=signup',
  );
});
