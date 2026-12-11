import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { PersistenceModule } from '../app/persistence.module';
import { AuthService } from './application/auth.service';
import { AuthTx } from './application/auth.tx';
import { SocialLoginUseCase } from './application';
import { SocialIdentityPort } from './application/outbound/social-identity.port';
import { AccessTokenPort } from './application/outbound/access-token.port';
import { SocialAccountPort } from './application/outbound/social-account.port';
import { AccessTokenAdapter } from './infra-external/access-token.adapter';
import { SocialIdentityAdapter } from './infra-external/social-identity.adapter';
import { SocialAccountAdapter } from './infra-persistence/command/social-account.adapter';
import { AuthController } from './web/auth.controller';
@Module({
  imports: [PersistenceModule, UserModule],
  controllers: [AuthController],
  providers: [
    AuthTx,
    { provide: SocialLoginUseCase, useClass: AuthService },
    { provide: SocialIdentityPort, useClass: SocialIdentityAdapter },
    { provide: AccessTokenPort, useClass: AccessTokenAdapter },
    { provide: SocialAccountPort, useClass: SocialAccountAdapter },
  ],
})
export class AuthModule {}
