import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { UserUseCase } from '../../user/application';
import type { VerifiedIdentity } from './outbound/social-identity.port';
import { SocialAccountPort } from './outbound/social-account.port';
import { AccessTokenPort } from './outbound/access-token.port';
import { InvalidSocialCredential } from './inbound/auth.errors';
@Injectable()
export class AuthTx {
  constructor(
    private readonly accounts: SocialAccountPort,
    private readonly profiles: UserUseCase,
    private readonly tokens: AccessTokenPort,
  ) {}
  @Transactional()
  async login(identity: VerifiedIdentity) {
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
      userId = await this.profiles.createProfile({
        name,
        email,
        phoneNumber,
        profileImageUrl,
      });
      await this.accounts.link(provider, subject, userId);
    }
    return { userId, ...(await this.tokens.issue(userId)) };
  }
}
