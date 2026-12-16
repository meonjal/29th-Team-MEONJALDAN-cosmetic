import type { Type } from '@nestjs/common';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';

export function ApiResponse<T>(model: Type<T>): Type<{ data: T }>;
export function ApiResponse<T>(model: [Type<T>]): Type<{ data: T[] }>;
export function ApiResponse<T>(model: Type<T> | [Type<T>]) {
  class Response {
    @ApiProperty({
      type: model,
      description: Array.isArray(model)
        ? '조회된 항목 목록입니다. 결과가 없으면 빈 배열입니다.'
        : '요청을 처리한 결과입니다.',
    })
    data!: T | T[];
  }
  return Response;
}

@ApiSchema({
  description: '항목 수를 기준으로 다음 페이지 위치를 계산하는 정보입니다.',
})
export class OffsetPageInfo {
  @ApiProperty({
    description: '첫 결과 앞에서 건너뛴 항목 수입니다.',
    type: Number,
  })
  offset!: number;
  @ApiProperty({
    description: '한 페이지에서 요청한 최대 항목 수입니다.',
    type: Number,
  })
  limit!: number;
  @ApiProperty({
    description: '현재 페이지 범위와 무관한 전체 결과 수입니다.',
    type: Number,
  })
  total!: number;
}
@ApiSchema({
  description:
    '동일한 검색 조건에서 다음 결과를 요청할 때 사용하는 위치 정보입니다.',
})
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
    @ApiProperty({
      type: [model],
      description: '요청한 페이지의 항목입니다. 결과가 없으면 빈 배열입니다.',
    })
    data!: T[];
    @ApiProperty({
      type: pagination,
      description: '다음 페이지를 요청하기 위한 위치 정보입니다.',
    })
    pagination!: P;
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
