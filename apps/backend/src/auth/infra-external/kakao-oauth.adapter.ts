import { Injectable } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { InvalidSocialCredential, LoginUnavailable } from '../application';
import { KakaoOAuthPort } from '../application/outbound/kakao-oauth.port';

function config() {
  const clientId = process.env.KAKAO_CLIENT_ID?.trim();
  const secret = process.env.KAKAO_CLIENT_SECRET?.trim();
  const redirectUri = process.env.KAKAO_REDIRECT_URI?.trim();
  if (!clientId || !secret || !redirectUri || !URL.canParse(redirectUri))
    throw new LoginUnavailable();
  const { origin, protocol } = new URL(redirectUri);
  if (
    redirectUri !== origin + '/callback' ||
    (protocol !== 'https:' &&
      !(protocol === 'http:' && process.env.NODE_ENV !== 'production'))
  )
    throw new LoginUnavailable();
  return { clientId, secret, redirectUri, origin };
}

function stateFor(flow: string, secret: string) {
  return createHmac('sha256', secret).update(flow).digest('hex');
}

@Injectable()
export class KakaoOAuthAdapter implements KakaoOAuthPort {
  webOrigin() {
    return config().origin;
  }

  authorize(flow: string, rawNonce: string) {
    const { clientId, secret, redirectUri } = config();
    const url = new URL('https://kauth.kakao.com/oauth/authorize');
    url.search = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      state: stateFor(flow, secret),
      nonce: createHash('sha256').update(rawNonce).digest('hex'),
      scope: 'openid,profile_image',
    }).toString();
    return url.href;
  }

  async exchange(code: string, state: string, flow: string) {
    const { clientId, secret, redirectUri } = config();
    if (
      !/^[a-f0-9]{64}$/.test(state) ||
      !timingSafeEqual(Buffer.from(state), Buffer.from(stateFor(flow, secret)))
    )
      throw new InvalidSocialCredential();

    try {
      const response = await fetch('https://kauth.kakao.com/oauth/token', {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: secret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        }),
      });
      if (!response.ok) throw new LoginUnavailable();
      const tokens = await response.json();
      if (
        !tokens ||
        typeof tokens !== 'object' ||
        !('id_token' in tokens) ||
        !('access_token' in tokens) ||
        typeof tokens.id_token !== 'string' ||
        typeof tokens.access_token !== 'string'
      )
        throw new LoginUnavailable();
      return {
        idToken: tokens.id_token,
        accessToken: tokens.access_token,
      };
    } catch {
      throw new LoginUnavailable();
    }
  }
}
