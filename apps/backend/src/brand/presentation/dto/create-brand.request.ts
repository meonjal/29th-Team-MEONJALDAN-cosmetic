import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

@ApiSchema({
  description: '상품 등록과 프로필 선택에 사용할 브랜드 등록 정보입니다.',
})
export class CreateBrandRequest {
  @ApiProperty({ example: '피치룸', description: '앞뒤 공백 제거 후 1~40자' })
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
