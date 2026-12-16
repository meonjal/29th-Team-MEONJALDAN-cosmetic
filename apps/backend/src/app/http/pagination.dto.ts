import { Transform } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

function DecimalInteger() {
  return Transform(({ value }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  );
}

class PageSizeQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '페이지당 요청할 최대 항목 수입니다.',
    default: 20,
    minimum: 1,
    maximum: 100,
  })
  @DecimalInteger()
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
export class OffsetPageQuery extends PageSizeQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '처음부터 건너뛸 항목 수입니다. 첫 페이지는 0입니다.',
    default: 0,
    minimum: 0,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  @DecimalInteger()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset = 0;
}
export class CursorPageQuery extends PageSizeQuery {
  @ApiPropertyOptional({
    type: String,
    description:
      '같은 검색어의 이전 응답에서 받은 nextCursor입니다. 처음에는 생략하세요.',
    minLength: 1,
    maxLength: 2048,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(1, 2048)
  cursor?: string;
}
