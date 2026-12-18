import { isUUID } from 'class-validator';
import type { PostFeedScope, PostListPosition } from '../application';
import { ApiHttpException } from '../../app/http/error-response';
export type CursorScope =
  | Exclude<PostFeedScope, { kind: 'FOLLOWING' }>
  | { kind: 'BOOKMARK' | 'FOLLOWING'; id: string };

export function encodePostCursor(
  scope: CursorScope,
  position: PostListPosition,
) {
  return Buffer.from(
    [
      scope.kind,
      'id' in scope ? scope.id : '',
      position.at,
      position.postId,
    ].join('|'),
  ).toString('base64url');
}
export function decodePostCursor(
  scope: CursorScope,
  cursor: string,
): PostListPosition {
  const [, , at, postId] = Buffer.from(cursor, 'base64url')
    .toString()
    .split('|');
  const date = new Date(at);
  if (
    !isUUID(postId, '4') ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) ||
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.toISOString().slice(0, 23) !== at.slice(0, 23) ||
    encodePostCursor(scope, { at, postId }) !== cursor
  )
    throw new ApiHttpException(
      400,
      'POST_LIST_CURSOR_INVALID',
      '게시글 목록 커서가 올바르지 않습니다.',
    );
  return { at, postId };
}
