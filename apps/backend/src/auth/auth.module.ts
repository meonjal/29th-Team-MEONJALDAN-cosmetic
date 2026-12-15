import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { PersistenceModule } from '../app/persistence.module';
import { AuthService } from './application/auth.service';
import { AuthTx } from './application/auth.tx';
import { SocialLoginUseCase } from './application';
import { SocialIdentityPort } from './application/outbound/social-identity.port';
import { SessionModule } from './session.module';
import { SocialAccountPort } from './application/outbound/social-account.port';
import { SocialIdentityAdapter } from './infra-external/social-identity.adapter';
import { SocialAccountAdapter } from './infra-persistence/command/social-account.adapter';
import { AuthController } from './presentation/auth.controller';
@Module({
  imports: [PersistenceModule, UserModule, SessionModule],
  controllers: [AuthController],
  providers: [
    AuthTx,
    { provide: SocialLoginUseCase, useClass: AuthService },
    { provide: SocialIdentityPort, useClass: SocialIdentityAdapter },
    { provide: SocialAccountPort, useClass: SocialAccountAdapter },
  ],
})
export class AuthModule {}
