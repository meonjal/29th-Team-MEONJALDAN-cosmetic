import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { KakaoLoginController } from './presentation/kakao-login.controller';
import { KakaoLoginService } from './application/kakao-login.service';
import { KakaoOAuthPort } from './application/outbound/kakao-oauth.port';
import { KakaoOAuthAdapter } from './infra-external/kakao-oauth.adapter';
import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { PersistenceModule } from '../app/persistence.module';
import { AuthService } from './application/auth.service';
import { AuthTx } from './application/auth.tx';
import { SocialLoginUseCase, KakaoLoginUseCase } from './application';
import { SocialIdentityPort } from './application/outbound/social-identity.port';
import { SessionModule } from './session.module';
import { SocialAccountPort } from './application/outbound/social-account.port';
import { SocialIdentityAdapter } from './infra-external/social-identity.adapter';
import { SocialAccountAdapter } from './infra-persistence/command/social-account.adapter';
import { AuthController } from './presentation/auth.controller';
@Module({
  imports: [
    InAppNotificationModule,
    PersistenceModule,
    UserModule,
    SessionModule,
  ],
  controllers: [AuthController, KakaoLoginController],
  providers: [
    AuthTx,
    { provide: KakaoOAuthPort, useClass: KakaoOAuthAdapter },
    { provide: KakaoLoginUseCase, useClass: KakaoLoginService },
    { provide: SocialLoginUseCase, useClass: AuthService },
    { provide: SocialIdentityPort, useClass: SocialIdentityAdapter },
    { provide: SocialAccountPort, useClass: SocialAccountAdapter },
  ],
})
export class AuthModule {}
