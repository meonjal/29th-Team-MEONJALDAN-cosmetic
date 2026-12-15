import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { ServerResponse } from 'node:http';
import { ApiHttpException } from '../../app/http/error-response';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  InvalidSignupConsent,
  KakaoLoginUseCase,
  SIGNUP_POLICY_VERSION,
} from '../application';
import { sessionCookie } from './session.guard';

function flowCookie(origin: string, flow: string, maxAge: number) {
  const secure = origin.startsWith('https:') ? '; Secure' : '';
  return `cosmetic_kakao_flow=${flow}; Path=/callback; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function redirect(
  response: ServerResponse,
  location: string,
  cookies: string[],
) {
  response.writeHead(303, {
    Location: location,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Set-Cookie': cookies,
  });
  response.end();
}

// 브라우저 탐색 전용 경로다. JSON 클라이언트 생성에서 제외한다.
@ApiExcludeController()
@Controller('auth/kakao')
@UseGuards(DatabaseGuard)
export class KakaoLoginController {
  constructor(private readonly login: KakaoLoginUseCase) {}

  private webOrigin() {
    try {
      return this.login.webOrigin();
    } catch {
      throw new ApiHttpException(
        503,
        'SOCIAL_LOGIN_UNAVAILABLE',
        '카카오 로그인 설정이 필요합니다.',
      );
    }
  }

  @Post()
  start(
    @Headers('origin') origin: string | undefined,
    @Body() form: Record<string, unknown> | undefined,
    @Res() response: ServerResponse,
  ) {
    if (this.webOrigin() !== origin)
      throw new ApiHttpException(
        403,
        'ORIGIN_INVALID',
        '요청 출처를 확인하세요.',
      );
    const signup = form?.signup !== undefined;
    if (
      signup &&
      (form.signup !== SIGNUP_POLICY_VERSION ||
        form.terms !== 'on' ||
        form.privacy !== 'on')
    )
      throw new ApiHttpException(
        400,
        'SIGNUP_CONSENT_REQUIRED',
        '필수 동의를 확인하세요.',
      );
    const { flow, location, maxAge } = this.login.start(
      signup ? form.marketing === 'on' : undefined,
    );
    redirect(response, location, [flowCookie(origin, flow, maxAge)]);
  }

  @Get('callback')
  async finish(
    @Headers('cookie') cookie: string | undefined,
    @Query() query: Record<string, unknown>,
    @Res() response: ServerResponse,
  ) {
    const origin = this.webOrigin();
    const cookies = [flowCookie(origin, '', 0)];
    const flow =
      /(?:^|;\s*)cosmetic_kakao_flow=([^;]+)/.exec(cookie ?? '')?.[1] ?? '';
    const { code, state } = query;
    let path = '/?login=failed';
    if (
      typeof code === 'string' &&
      typeof state === 'string' &&
      !('error' in query)
    ) {
      try {
        const { sessionId, expiresIn } = await this.login.finish(
          flow,
          code,
          state,
        );
        cookies.push(sessionCookie(sessionId, expiresIn));
        path = '/';
      } catch (error) {
        if (error instanceof InvalidSignupConsent) path = '/?login=signup';
      }
    }
    redirect(response, origin + path, cookies);
  }
}
