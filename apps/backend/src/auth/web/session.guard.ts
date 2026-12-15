import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { ApiHttpException } from '../../app/http/error-response';
import { SessionPort } from '../application/outbound/session.port';

export type UserRequest = IncomingMessage & {
  userId: string;
  sessionId: string;
};
export const SESSION_COOKIE = 'cosmetic_session';

export function sessionCookie(value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return (
    SESSION_COOKIE +
    '=' +
    value +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    maxAge +
    secure
  );
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionPort) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<UserRequest>();
    const match = /(?:^|;\s*)cosmetic_session=([a-f0-9]{64})(?:;|$)/.exec(
      req.headers.cookie ?? '',
    );
    const userId = match && (await this.sessions.findUser(match[1]));
    if (!userId || !match)
      throw new ApiHttpException(
        401,
        'USER_UNAUTHORIZED',
        '사용자 인증이 필요합니다.',
      );
    req.userId = userId;
    req.sessionId = match[1];
    return true;
  }
}
