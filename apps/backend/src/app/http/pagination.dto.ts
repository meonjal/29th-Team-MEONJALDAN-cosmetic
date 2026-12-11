import { Transform } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

function DecimalInteger() {
  return Transform(({ value }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  );
}

class PageSizeQuery {
  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @DecimalInteger()
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
export class OffsetPageQuery extends PageSizeQuery {
  @ApiPropertyOptional({
    type: Number,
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
  @ApiPropertyOptional({ type: String, minLength: 1, maxLength: 2048 })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(1, 2048)
  cursor?: string;
}
