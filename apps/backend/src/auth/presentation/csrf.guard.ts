import {
  applyDecorators,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiForbiddenResponse, ApiHeader } from '@nestjs/swagger';
import type { IncomingMessage } from 'node:http';
import { ApiHttpException } from '../../app/http/error-response';

class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (request.headers['x-csrf-protection'] !== '1')
      throw new ApiHttpException(
        403,
        'CSRF_REJECTED',
        'CSRF 방어 헤더가 필요합니다.',
      );
    return true;
  }
}

export function ProtectMutation() {
  return applyDecorators(
    UseGuards(CsrfGuard),
    ApiHeader({
      name: 'X-CSRF-Protection',
      required: true,
      schema: { type: 'string', enum: ['1'], default: '1' },
    }),
    ApiForbiddenResponse({ description: 'CSRF 방어 헤더 누락 또는 불일치' }),
  );
}
