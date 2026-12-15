import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  KakaoLoginUseCase,
  InvalidSocialCredential,
  SocialLoginUseCase,
  SocialLoginCommand,
  SIGNUP_POLICY_VERSION,
} from './index';
import { KakaoOAuthPort } from './outbound/kakao-oauth.port';

const maxAge = 600;

@Injectable()
export class KakaoLoginService implements KakaoLoginUseCase {
  constructor(
    private readonly oauth: KakaoOAuthPort,
    private readonly auth: SocialLoginUseCase,
  ) {}

  webOrigin() {
    return this.oauth.webOrigin();
  }

  start(marketingOptIn?: boolean) {
    const mode =
      marketingOptIn === undefined
        ? 'login'
        : SIGNUP_POLICY_VERSION + (marketingOptIn ? '-yes' : '-no');
    const rawNonce = randomBytes(32).toString('hex');
    const flow = [rawNonce, Date.now() + maxAge * 1000, mode].join('.');
    return { flow, location: this.oauth.authorize(flow, rawNonce), maxAge };
  }

  async finish(flow: string, code: string, state: string) {
    const [rawNonce, expiry, mode] = flow.split('.');
    if (
      !code ||
      !/^[a-f0-9]{64}\.\d+\.(login|v\d+-(yes|no))$/.test(flow) ||
      Number(expiry) <= Date.now()
    )
      throw new InvalidSocialCredential();
    const { idToken, accessToken } = await this.oauth.exchange(
      code,
      state,
      flow,
    );
    const [policyVersion, marketing] = mode.split('-');
    return this.auth.socialLogin(
      new SocialLoginCommand(
        'kakao',
        idToken,
        rawNonce,
        accessToken,
        undefined,
        mode === 'login'
          ? undefined
          : {
              policyVersion,
              termsAccepted: true,
              privacyAccepted: true,
              marketingOptIn: marketing === 'yes',
            },
      ),
    );
  }
}
