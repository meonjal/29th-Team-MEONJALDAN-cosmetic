import { Injectable } from '@nestjs/common';
import type { SocialLoginCommand, SocialLoginUseCase } from './index';
import { SocialIdentityPort } from './outbound/social-identity.port';
import { AuthTx } from './auth.tx';
@Injectable()
export class AuthService implements SocialLoginUseCase {
  constructor(
    private readonly identities: SocialIdentityPort,
    private readonly tx: AuthTx,
  ) {}
  async socialLogin(command: SocialLoginCommand) {
    return this.tx.login(
      await this.identities.verify(command),
      command.signupConsent,
    );
  }
}
