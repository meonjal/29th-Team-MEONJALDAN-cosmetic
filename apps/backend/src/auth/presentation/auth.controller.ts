import { ApiHttpException } from '../../app/http/error-response';
import {
  Req,
  Res,
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiBody,
  ApiExtraModels,
  getSchemaPath,
  ApiOperation,
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  SIGNUP_POLICY_VERSION,
  InvalidSignupConsent,
  InvalidLoginInput,
  InvalidSocialCredential,
  LoginUnavailable,
  SocialLoginCommand,
  SocialLoginUseCase,
} from '../application';
import { SocialLoginRequest } from './dto/social-login.request';
import { SocialLoginApiResponse } from './dto/social-login.response';

import type { ServerResponse } from 'node:http';
import { SessionPort } from '../application/outbound/session.port';
import { SessionGuard, sessionCookie, type UserRequest } from './session.guard';
import { ProtectMutation } from './csrf.guard';

const cookieHeader = {
  'Set-Cookie': {
    description: 'HttpOnly 세션 쿠키. 운영 환경은 Secure 적용',
    schema: { type: 'string' },
  },
};
const exampleCredentials = {
  idToken: 'example.id.token',
  rawNonce: 'a'.repeat(64),
};

@ApiExtraModels(SocialLoginRequest)
@ApiTags('user')
@Controller('users')
@UseGuards(DatabaseGuard)
export class AuthController {
  constructor(
    private readonly auth: SocialLoginUseCase,
    private readonly sessions: SessionPort,
  ) {}

  @Post('social-login')
  @ProtectMutation()
  @ApiOperation({
    summary: '소셜 로그인 및 최초 가입',
    description:
      '카카오 또는 Apple의 ID 토큰과 이번 인증에 사용한 rawNonce를 전송합니다. 성공 시 HttpOnly 회원 세션 쿠키를 발급합니다. kakaoAccessToken은 카카오에서만, appleName은 Apple에서만 사용하세요. ' +
      '동의 없이 로그인 시 신규 계정이면 400 SIGNUP_CONSENT_REQUIRED를 반환합니다. 필수 항목과 화면에 표시한 약관 버전을 담아 다시 요청하세요. 재로그인에는 동의가 필요하지 않습니다.',
  })
  @ApiBody({
    schema: { $ref: getSchemaPath(SocialLoginRequest) },
    examples: {
      signup: {
        summary: '최초 가입 · 마케팅 수신 거부',
        value: {
          provider: 'kakao',
          ...exampleCredentials,
          signupConsent: {
            policyVersion: SIGNUP_POLICY_VERSION,
            termsAccepted: true,
            privacyAccepted: true,
            marketingOptIn: false,
          },
        },
      },
      returning: {
        summary: '재로그인 · 동의 생략',
        value: { provider: 'apple', ...exampleCredentials },
      },
    },
  })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SocialLoginApiResponse, headers: cookieHeader })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiUnauthorizedResponse({ description: '인증 실패 또는 이미 사용한 nonce' })
  @ApiServiceUnavailableResponse({
    description: '인증 제공자 또는 서버 설정 오류',
  })
  async socialLogin(
    @Res({ passthrough: true }) response: ServerResponse,
    @Body() body: SocialLoginRequest,
  ): Promise<SocialLoginApiResponse> {
    try {
      const command = new SocialLoginCommand(
        body.provider,
        body.idToken,
        body.rawNonce,
        body.kakaoAccessToken,
        body.appleName,
        body.signupConsent,
      );
      const { userId, expiresIn, sessionId } =
        await this.auth.socialLogin(command);
      response.setHeader('Set-Cookie', sessionCookie(sessionId, expiresIn));
      return { data: { userId, expiresIn } };
    } catch (error: unknown) {
      if (error instanceof InvalidSignupConsent)
        throw new ApiHttpException(
          400,
          'SIGNUP_CONSENT_REQUIRED',
          error.message,
          error.fields,
        );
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

  @Post('logout')
  @UseGuards(SessionGuard)
  @ProtectMutation()
  @ApiCookieAuth('session')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @ApiNoContentResponse({
    description: '현재 세션 폐기 및 쿠키 삭제',
    headers: cookieHeader,
  })
  @ApiUnauthorizedResponse({ description: '세션이 없거나 만료됨' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  @ApiOperation({
    summary: '회원 로그아웃',
    description:
      '현재 브라우저의 회원 세션을 삭제하고 쿠키를 만료시킵니다. 401이면 로컬 로그인 상태도 정리하세요.',
  })
  async logout(
    @Req() request: UserRequest,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    await this.sessions.revoke(request.sessionId);
    response.setHeader('Set-Cookie', sessionCookie('', 0));
  }
}
