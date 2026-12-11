import type { SocialProvider } from '../../domain/social-provider';
export abstract class SocialAccountPort {
  abstract consumeNonce(hash: string, expiresAt: Date): Promise<boolean>;
  abstract findUserIdForLogin(
    provider: SocialProvider,
    subject: string,
  ): Promise<string | null>;
  abstract link(
    provider: SocialProvider,
    subject: string,
    userId: string,
  ): Promise<void>;
}
