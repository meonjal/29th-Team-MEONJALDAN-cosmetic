import { ApiHttpException } from './http/error-response';
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.ADMIN_API_KEY;
    if (!expected || Buffer.byteLength(expected) < 32) {
      throw new ApiHttpException(
        503,
        'ADMIN_AUTH_UNAVAILABLE',
        '관리자 인증 설정이 필요합니다.',
      );
    }
    const { headers } = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const supplied = headers['x-admin-api-key'];
    if (
      typeof supplied !== 'string' ||
      !timingSafeEqual(
        createHash('sha256').update(expected).digest(),
        createHash('sha256').update(supplied).digest(),
      )
    )
      throw new ApiHttpException(
        401,
        'ADMIN_UNAUTHORIZED',
        '관리자 인증이 필요합니다.',
      );
    return true;
  }
}
