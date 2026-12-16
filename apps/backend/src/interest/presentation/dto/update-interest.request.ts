import { ApiSchema, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

@ApiSchema({
  description: '이름과 정렬 순서 중 변경할 항목을 하나 이상 보냅니다.',
})
export class UpdateInterestRequest {
  @ApiPropertyOptional({ description: '앞뒤 공백 제거 후 1~40자' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  name?: string;
  @ApiPropertyOptional({
    description: '변경할 표시 순서입니다. 생략하면 기존 값을 유지합니다.',
    minimum: 0,
    maximum: 2147483647,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
