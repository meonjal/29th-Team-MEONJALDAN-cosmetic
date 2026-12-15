import type { SignupConsent } from '../../domain/signup-consent';
import type { SocialProvider } from '../../domain/social-provider';
export abstract class SocialAccountPort {
  abstract consumeNonce(hash: string, expiresAt: Date): Promise<boolean>;
  abstract findUserIdForLogin(
    provider: SocialProvider,
    subject: string,
  ): Promise<string | null>;
  abstract recordSignupConsent(
    userId: string,
    consent: SignupConsent,
  ): Promise<void>;
  abstract link(
    provider: SocialProvider,
    subject: string,
    userId: string,
  ): Promise<void>;
}
