import { isUUID } from 'class-validator';
import { ApiHttpException } from '../../app/http/error-response';
import type { Position } from '../application';

export function encodePosition({ createdAt, id }: Position) {
  return Buffer.from(createdAt.toISOString() + '|' + id).toString('base64url');
}
export function decodePosition(cursor: string): Position {
  const [date, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const createdAt = new Date(date);
  if (
    !isUUID(id, '4') ||
    !/^\d{4}-/.test(date) ||
    createdAt.getUTCFullYear() < 1 ||
    !Number.isFinite(createdAt.getTime()) ||
    encodePosition({ createdAt, id }) !== cursor
  )
    throw new ApiHttpException(
      400,
      'NOTIFICATION_CURSOR_INVALID',
      '알림 커서가 올바르지 않습니다.',
    );
  return { createdAt, id };
}
