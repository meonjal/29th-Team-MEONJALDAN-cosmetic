import type { SocialLoginCommand, SocialProvider } from '../index';

export type VerifiedIdentity = {
  provider: SocialProvider;
  subject: string;
  name?: string;
  email?: string;
  phoneNumber?: string;
  profileImageUrl?: string;
  nonceHash: string;
  expiresAt: Date;
};

export abstract class SocialIdentityPort {
  abstract verify(command: SocialLoginCommand): Promise<VerifiedIdentity>;
}
