import { createHash } from 'node:crypto';
import { isUUID } from 'class-validator';
import { ApiHttpException } from '../../app/http/error-response';
import type { AdminUserFilters, UserBoundary } from '../application';
export function adminUserScope({
  query,
  userId,
  provider,
  joinedFrom,
  joinedTo,
}: AdminUserFilters) {
  return (
    'admin-users-v1:' +
    createHash('sha256')
      .update(
        JSON.stringify([query || null, userId, provider, joinedFrom, joinedTo]),
      )
      .digest('base64url')
  );
}
export function encodeAdminUserCursor(scope: string, boundary: UserBoundary) {
  return Buffer.from(
    [scope, boundary.joinedAt, boundary.userId].join('|'),
  ).toString('base64url');
}
export function decodeAdminUserCursor(
  scope: string,
  cursor: string,
): UserBoundary {
  const [, at, userId] = Buffer.from(cursor, 'base64url').toString().split('|');
  const boundary = { joinedAt: at || null, userId };
  const date = new Date(at);
  if (
    !isUUID(userId, '4') ||
    (at &&
      (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) ||
        !Number.isFinite(date.getTime()) ||
        date.getUTCFullYear() < 1 ||
        date.toISOString().slice(0, 23) !== at.slice(0, 23))) ||
    encodeAdminUserCursor(scope, boundary) !== cursor
  )
    throw new ApiHttpException(
      400,
      'ADMIN_USER_CURSOR_INVALID',
      '회원 조회 커서가 올바르지 않습니다.',
    );
  return boundary;
}
