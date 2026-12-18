import {
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { adminOnly } from '../../app/http/admin-endpoint';
import { Reflector } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ApiHttpException } from '../../app/http/error-response';
import {
  AdminAuthUseCase,
  type Principal,
  sessionSeconds,
} from '../application';
import { AdminRequestLimit } from './admin-request-limit';
export type AdminRequest = IncomingMessage & {
  admin: Principal;
  body?: { loginId?: unknown };
};
export function cookie(token: string) {
  const attributes = '; HttpOnly; SameSite=Lax; Max-Age=';
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const expired = '0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  return [
    // 같은 이름의 쿠키를 덮어쓰는 클라이언트를 위해 이전 경로부터 만료시킨다.
    `cosmetic_admin_session=; Path=/api/admin${attributes}${expired}${secure}`,
    `cosmetic_admin_session=${token}; Path=/api${attributes}${token ? sessionSeconds : expired}${secure}`,
  ];
}
export const LoginOnly = () => SetMetadata('admin:login', true);
export const CheckPassword = () => SetMetadata('admin:password', true);
export const DuringSetup = () => SetMetadata('admin:setup', true);
export function clientInfo(req: IncomingMessage) {
  return {
    ipAddress: req.socket.remoteAddress ?? 'unknown',
    userAgent: (req.headers['user-agent'] ?? '').slice(0, 512),
  };
}
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly limit = new AdminRequestLimit();
  constructor(
    private readonly auth: AdminAuthUseCase,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (!this.reflector.get(adminOnly, context.getClass())) return true;
    const http = context.switchToHttp();
    const req = http.getRequest<AdminRequest>();
    http.getResponse<ServerResponse>().setHeader('Cache-Control', 'no-store');
    const handler = context.getHandler();
    const login = this.reflector.get<boolean>('admin:login', handler);
    const token = /(?:^|;\s*)cosmetic_admin_session=([a-f0-9]{64})(?:;|$)/.exec(
      req.headers.cookie ?? '',
    )?.[1];
    // CSRF 검사를 통과하지 못한 요청은 유휴 시간을 갱신하지 않는다.
    if (
      (login || token) &&
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.headers['x-csrf-protection'] !== '1'
    )
      throw new ApiHttpException(
        403,
        'CSRF_REJECTED',
        'CSRF 방어 헤더가 필요합니다.',
      );
    if (!login) {
      const actor = token && (await this.auth.authenticate(token));
      if (!actor)
        throw new ApiHttpException(
          401,
          'ADMIN_UNAUTHORIZED',
          '관리자 인증이 필요합니다.',
        );
      if (
        actor.mustChangePassword &&
        !this.reflector.get<boolean>('admin:setup', handler)
      )
        throw new ApiHttpException(
          403,
          'ADMIN_PASSWORD_CHANGE_REQUIRED',
          '먼저 비밀번호를 변경하세요.',
        );
      req.admin = actor;
    }
    if (login || this.reflector.get<boolean>('admin:password', handler)) {
      const loginId = login ? req.body?.loginId : req.admin.loginId;
      if (!this.limit.accept(clientInfo(req).ipAddress, loginId))
        throw new ApiHttpException(
          429,
          'ADMIN_RATE_LIMIT',
          '잠시 후 다시 시도하세요.',
        );
    }
    return true;
  }
}
