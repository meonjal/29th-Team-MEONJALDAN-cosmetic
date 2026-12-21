import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiResponse } from '../../../app/http/success-response';

export class CategoryVersionRequest {
  @ApiProperty({
    description: '관리자 분류 목록에서 확인한 편집 버전',
    format: 'uuid',
  })
  @IsUUID('4')
  version!: string;
}
@ApiSchema({ description: '분류 버전과 변경할 항목을 한 개 이상 보냅니다.' })
export class UpdateCategoryRequest extends CategoryVersionRequest {
  @ApiPropertyOptional({
    description: '같은 부모 아래에서 고유한 이름',
    maxLength: 100,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  name?: string;
  @ApiPropertyOptional({
    description: '형제 사이 표시 순서',
    minimum: 0,
    maximum: 2147483647,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
  @ApiPropertyOptional({
    description: '자체 활성 설정. 상위가 비활성이면 회원에게 보이지 않습니다.',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
@ApiSchema({ description: '저장된 분류와 현재 버전입니다.' })
class UpdatedCategory {
  @ApiProperty({ description: '상품 분류 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '저장 후 버전', format: 'uuid' })
  version!: string;
}
@ApiSchema({ description: '분류 편집 결과입니다.' })
export class UpdatedCategoryResponse extends ApiResponse(UpdatedCategory) {}
