import type { SignupConsentInput } from '../../../domain/signup-consent';
import type { SocialProvider } from '../../../domain/social-provider';
import { InvalidLoginInput } from '../auth.errors';

export class SocialLoginCommand {
  readonly appleName?: string;

  constructor(
    readonly provider: SocialProvider,
    readonly idToken: string,
    readonly rawNonce: string,
    readonly kakaoAccessToken?: string,
    appleName?: string,
    readonly signupConsent?: SignupConsentInput,
  ) {
    if (
      !['apple', 'kakao'].includes(provider) ||
      typeof idToken !== 'string' ||
      !idToken.trim() ||
      idToken.length > 16384 ||
      typeof rawNonce !== 'string' ||
      !/^[a-zA-Z0-9_-]{32,128}$/.test(rawNonce)
    ) {
      throw new InvalidLoginInput();
    }
    if (
      kakaoAccessToken !== undefined &&
      (provider !== 'kakao' ||
        typeof kakaoAccessToken !== 'string' ||
        !/^[!-~]{1,4096}$/.test(kakaoAccessToken))
    ) {
      throw new InvalidLoginInput('kakaoAccessToken');
    }
    if (appleName !== undefined) {
      if (
        provider !== 'apple' ||
        typeof appleName !== 'string' ||
        !appleName.trim() ||
        appleName.length > 100 ||
        appleName.includes('\0')
      )
        throw new InvalidLoginInput('appleName');
      this.appleName = appleName.trim();
    }
  }
}

export type SocialLoginResult = {
  sessionId: string;
  expiresIn: number;
  userId: string;
};
