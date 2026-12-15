import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

export class UpdateInterestRequest {
  @ApiPropertyOptional({ description: '앞뒤 공백 제거 후 1~40자' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  name?: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647 })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
