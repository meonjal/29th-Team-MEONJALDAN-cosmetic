import { InitializeNotificationSettingsUseCase } from '../../in-app-notification/application';
import {
  SignupConsent,
  type SignupConsentInput,
} from '../domain/signup-consent';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { UserUseCase } from '../../user/application';
import type { VerifiedIdentity } from './outbound/social-identity.port';
import { SocialAccountPort } from './outbound/social-account.port';
import { SessionPort } from './outbound/session.port';
import { InvalidSocialCredential } from './inbound/auth.errors';
@Injectable()
export class AuthTx {
  constructor(
    private readonly notifications: InitializeNotificationSettingsUseCase,
    private readonly accounts: SocialAccountPort,
    private readonly profiles: UserUseCase,
    private readonly sessions: SessionPort,
  ) {}
  @Transactional()
  async login(identity: VerifiedIdentity, input?: SignupConsentInput) {
    const {
      provider,
      subject,
      nonceHash,
      expiresAt,
      name,
      email,
      phoneNumber,
      profileImageUrl,
    } = identity;
    if (!(await this.accounts.consumeNonce(nonceHash, expiresAt)))
      throw new InvalidSocialCredential();
    let userId = await this.accounts.findUserIdForLogin(provider, subject);
    if (userId === null) {
      const consent = SignupConsent.accept(input);
      userId = await this.profiles.createProfile({
        name,
        email,
        phoneNumber,
        profileImageUrl,
      });
      await this.accounts.link(provider, subject, userId);
      await this.accounts.recordSignupConsent(userId, consent);
      await this.notifications.initialize(userId);
    }
    return { userId, ...(await this.sessions.issue(userId)) };
  }
}
