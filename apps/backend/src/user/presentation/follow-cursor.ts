import { isUUID, Max, Min, IsInt } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CursorPageQuery } from '../../app/http/pagination.dto';
import { ApiHttpException } from '../../app/http/error-response';
import type { FollowPosition, FollowQuery } from '../application';

export class FollowPageQuery extends CursorPageQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '페이지당 회원 수',
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsInt()
  @Min(1)
  @Max(50)
  override limit = 20;
}
type Scope = Pick<FollowQuery, 'targetId' | 'direction'>;
export function encodeFollowCursor(scope: Scope, position: FollowPosition) {
  return Buffer.from(
    [scope.targetId, scope.direction, position.createdAt, position.userId].join(
      '|',
    ),
  ).toString('base64url');
}
export function decodeFollowCursor(
  scope: Scope,
  cursor: string,
): FollowPosition {
  const [, , createdAt, userId] = Buffer.from(cursor, 'base64url')
    .toString()
    .split('|');
  const date = new Date(createdAt);
  if (
    !isUUID(userId, '4') ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(createdAt) ||
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.toISOString().slice(0, 23) !== createdAt.slice(0, 23) ||
    encodeFollowCursor(scope, { createdAt, userId }) !== cursor
  )
    throw new ApiHttpException(
      400,
      'FOLLOW_CURSOR_INVALID',
      '팔로우 목록 커서가 올바르지 않습니다.',
    );
  return { createdAt, userId };
}
