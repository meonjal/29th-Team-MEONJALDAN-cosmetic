import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

@ApiSchema({ description: '회원 프로필에서 선택할 관심사 등록 정보입니다.' })
export class CreateInterestRequest {
  @ApiProperty({ example: '립', description: '앞뒤 공백 제거 후 1~40자' })
  @IsString()
  name!: string;
  @ApiPropertyOptional({
    description: '낮을수록 먼저 표시',
    minimum: 0,
    maximum: 2147483647,
    default: 1000,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
