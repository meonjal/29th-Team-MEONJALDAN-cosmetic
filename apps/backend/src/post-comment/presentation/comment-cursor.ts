import { isUUID } from 'class-validator';
import type { CommentPosition } from '../application';
import { ApiHttpException } from '../../app/http/error-response';
export function encodeCommentCursor(scope: string, position: CommentPosition) {
  return Buffer.from(
    ['comments-v1', scope, position.at, position.id].join('|'),
  ).toString('base64url');
}
export function decodeCommentCursor(
  scope: string,
  cursor: string,
): CommentPosition {
  const [, , at, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const date = new Date(at);
  if (
    !isUUID(id, '4') ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) ||
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.toISOString().slice(0, 23) !== at.slice(0, 23) ||
    encodeCommentCursor(scope, { at, id }) !== cursor
  )
    throw new ApiHttpException(
      400,
      'POST_COMMENT_CURSOR_INVALID',
      '댓글 목록 커서가 올바르지 않습니다.',
    );
  return { at, id };
}
