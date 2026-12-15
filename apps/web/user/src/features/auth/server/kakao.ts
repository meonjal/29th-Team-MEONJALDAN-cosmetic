import { createHash, createHmac, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

const cookieName = 'cosmetic_kakao_flow';
const lifetime = 600;
const noStore = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

function config() {
  const clientId = process.env.KAKAO_CLIENT_ID;
  const secret = process.env.KAKAO_CLIENT_SECRET;
  const redirectUri = process.env.KAKAO_REDIRECT_URI;
  if (!clientId || !secret || !redirectUri) return null;
  return { clientId, secret, redirectUri, origin: new URL(redirectUri).origin };
}

function stateFor(flow: string, secret: string) {
  return createHmac('sha256', secret).update(flow).digest('hex');
}

export async function startKakao(request: NextRequest) {
  const cfg = config();
  if (!cfg)
    return new Response('카카오 로그인 설정이 필요합니다.', { status: 503 });
  if (request.headers.get('origin') !== cfg.origin)
    return new Response(null, { status: 403 });
  const form = await request.formData();
  const signup = form.get('signup') === 'v1';
  if (signup && (form.get('terms') !== 'on' || form.get('privacy') !== 'on'))
    return new Response('필수 동의를 확인하세요.', { status: 400 });
  const consent = signup
    ? form.get('marketing') === 'on'
      ? 'v1-yes'
      : 'v1-no'
    : 'login';
  const rawNonce = randomBytes(32).toString('hex');
  const flow = [rawNonce, Date.now() + lifetime * 1000, consent].join('.');
  const url = new URL('https://kauth.kakao.com/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: 'code',
    redirect_uri: cfg.redirectUri,
    state: stateFor(flow, cfg.secret),
    nonce: createHash('sha256').update(rawNonce).digest('hex'),
    scope: 'openid,profile_image',
  }).toString();
  const response = NextResponse.redirect(url, {
    status: 303,
    headers: noStore,
  });
  response.cookies.set(cookieName, flow, {
    httpOnly: true,
    secure: cfg.redirectUri.startsWith('https:'),
    sameSite: 'lax',
    path: '/callback',
    maxAge: lifetime,
  });
  return response;
}

export async function finishKakao(request: NextRequest) {
  const cfg = config();
  if (!cfg)
    return new Response('카카오 로그인 설정이 필요합니다.', { status: 503 });
  const { origin } = cfg;
  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, origin), {
      status: 303,
      headers: noStore,
    });
    response.cookies.set(cookieName, '', { path: '/callback', maxAge: 0 });
    return response;
  }
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const flow = request.cookies.get(cookieName)?.value ?? '';
  const [rawNonce, expiry, mode] = flow.split('.');
  if (
    !code ||
    !/^[a-f0-9]{64}\.\d+\.(login|v1-yes|v1-no)$/.test(flow) ||
    Number(expiry) <= Date.now() ||
    params.get('state') !== stateFor(flow, cfg.secret)
  )
    return finish('/?login=failed');
  try {
    const tokenResponse = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.secret,
        grant_type: 'authorization_code',
        redirect_uri: cfg.redirectUri,
        code,
      }),
    });
    if (!tokenResponse.ok) return finish('/?login=failed');
    const tokens = await tokenResponse.json();
    if (
      typeof tokens.id_token !== 'string' ||
      typeof tokens.access_token !== 'string'
    )
      return finish('/?login=failed');
    const login = await fetch(
      new URL(
        '/api/users/social-login',
        process.env.API_ORIGIN ||
          process.env.COSMETIC_BACKEND_URL ||
          'http://localhost:3000',
      ),
      {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Protection': '1',
        },
        body: JSON.stringify({
          provider: 'kakao',
          idToken: tokens.id_token,
          kakaoAccessToken: tokens.access_token,
          rawNonce,
          signupConsent:
            mode === 'login'
              ? undefined
              : {
                  policyVersion: 'v1',
                  termsAccepted: true,
                  privacyAccepted: true,
                  marketingOptIn: mode === 'v1-yes',
                },
        }),
      },
    );
    if (!login.ok) {
      const body = await login.json();
      return finish(
        login.status === 400 && body.error?.code === 'SIGNUP_CONSENT_REQUIRED'
          ? '/?login=signup'
          : '/?login=failed',
      );
    }
    const session = login.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith('cosmetic_session='));
    if (!session) return finish('/?login=failed');
    const response = finish('/');
    response.headers.append('Set-Cookie', session);
    return response;
  } catch {
    return finish('/?login=failed');
  }
}
