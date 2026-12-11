import { ApiHttpException } from '../../app/http/error-response';
import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { errors, jwtVerify } from 'jose';
import { isUUID } from 'class-validator';
import { LoginUnavailable } from '../application';
import {
  accessTokenKey,
  USER_TOKEN_AUDIENCE,
  USER_TOKEN_ISSUER,
} from '../infra-external/access-token.config';

export type UserRequest = {
  headers: { authorization?: string };
  userId: string;
};

@Injectable()
export class UserTokenGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<UserRequest>();
    const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
    if (!match)
      throw new ApiHttpException(
        401,
        'USER_UNAUTHORIZED',
        '사용자 인증이 필요합니다.',
      );
    try {
      const { payload } = await jwtVerify(match[1], accessTokenKey(), {
        algorithms: ['HS256'],
        issuer: USER_TOKEN_ISSUER,
        audience: USER_TOKEN_AUDIENCE,
        requiredClaims: ['exp', 'sub', 'iat'],
      });
      if (typeof payload.sub !== 'string' || !isUUID(payload.sub, '4'))
        throw new ApiHttpException(
          401,
          'USER_UNAUTHORIZED',
          '사용자 인증이 필요합니다.',
        );
      req.userId = payload.sub;
      return true;
    } catch (error) {
      if (error instanceof LoginUnavailable)
        throw new ApiHttpException(
          503,
          'TOKEN_SERVICE_UNAVAILABLE',
          '서비스 토큰 설정이 필요합니다.',
        );
      if (error instanceof errors.JOSEError)
        throw new ApiHttpException(
          401,
          'USER_UNAUTHORIZED',
          '사용자 인증이 필요합니다.',
        );
      throw error;
    }
  }
}
