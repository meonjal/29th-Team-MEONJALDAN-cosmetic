import { ApiHttpException } from '../../app/http/error-response';
import {
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  InvalidLoginInput,
  InvalidSocialCredential,
  LoginUnavailable,
  SocialLoginCommand,
  SocialLoginUseCase,
} from '../application';
import { SocialLoginRequest } from './dto/social-login.request';
import { SocialLoginApiResponse } from './dto/social-login.response';

@ApiTags('user')
@Controller('users')
@UseGuards(DatabaseGuard)
export class AuthController {
  constructor(private readonly auth: SocialLoginUseCase) {}

  @Post('social-login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SocialLoginApiResponse })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiUnauthorizedResponse({ description: '인증 실패 또는 이미 사용한 nonce' })
  @ApiServiceUnavailableResponse({
    description: '인증 제공자 또는 서버 설정 오류',
  })
  async socialLogin(
    @Body() body: SocialLoginRequest,
  ): Promise<SocialLoginApiResponse> {
    try {
      const command = new SocialLoginCommand(
        body.provider,
        body.idToken,
        body.rawNonce,
        body.kakaoAccessToken,
        body.appleName,
      );
      return { data: await this.auth.socialLogin(command) };
    } catch (error: unknown) {
      if (error instanceof InvalidLoginInput)
        throw new ApiHttpException(
          400,
          'SOCIAL_LOGIN_INVALID',
          '로그인 입력을 확인하세요.',
          error.field
            ? { [error.field]: ['제공자와 입력값을 확인하세요.'] }
            : undefined,
        );
      if (error instanceof InvalidSocialCredential)
        throw new ApiHttpException(
          401,
          'SOCIAL_CREDENTIAL_INVALID',
          '소셜 인증에 실패했습니다.',
        );
      if (error instanceof LoginUnavailable)
        throw new ApiHttpException(
          503,
          'SOCIAL_LOGIN_UNAVAILABLE',
          '소셜 로그인을 사용할 수 없습니다.',
        );
      throw error;
    }
  }
}
