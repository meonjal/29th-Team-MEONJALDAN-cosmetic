import type { Type } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';

export function ApiResponse<T>(model: Type<T>): Type<{ data: T }>;
export function ApiResponse<T>(model: [Type<T>]): Type<{ data: T[] }>;
export function ApiResponse<T>(model: Type<T> | [Type<T>]) {
  class Response {
    @ApiProperty({ type: model }) data!: T | T[];
  }
  return Response;
}

export class OffsetPageInfo {
  @ApiProperty({ type: Number }) offset!: number;
  @ApiProperty({ type: Number }) limit!: number;
  @ApiProperty({ type: Number }) total!: number;
}
export class CursorPageInfo {
  @ApiProperty({
    type: String,
    nullable: true,
    description: '마지막 페이지에서는 null',
  })
  nextCursor!: string | null;
}

function pageResponse<T, P>(model: Type<T>, pagination: Type<P>) {
  class Response {
    @ApiProperty({ type: [model] }) data!: T[];
    @ApiProperty({ type: pagination }) pagination!: P;
  }
  return Response;
}

export function OffsetPageResponse<T>(model: Type<T>) {
  return pageResponse(model, OffsetPageInfo);
}
export function CursorPageResponse<T>(model: Type<T>) {
  return pageResponse(model, CursorPageInfo);
}

/** 정렬된 limit + 1개 조회 결과에서 다음 페이지의 시작점을 정한다. */
export function cursorPage<T>(
  rows: readonly T[],
  limit: number,
  cursorFor: (item: T) => string,
): { data: T[]; pagination: CursorPageInfo } {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new RangeError('limit은 양의 정수여야 합니다.');
  const data = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? cursorFor(data[limit - 1]) : null;
  return { data, pagination: { nextCursor } };
}
