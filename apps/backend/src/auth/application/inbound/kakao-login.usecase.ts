import type { SocialLoginResult } from './dto/social-login.dto';

export abstract class KakaoLoginUseCase {
  abstract webOrigin(): string;
  abstract start(marketingOptIn?: boolean): {
    flow: string;
    location: string;
    maxAge: number;
  };
  abstract finish(
    flow: string,
    code: string,
    state: string,
  ): Promise<SocialLoginResult>;
}
