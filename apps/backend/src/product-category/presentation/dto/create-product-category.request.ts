import { PRODUCT_TYPES, type ProductType } from '../../application';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
@ApiSchema({
  description: '최상위 분류 또는 기존 분류의 하위 항목을 등록합니다.',
})
export class CreateProductCategoryRequest {
  @ApiPropertyOptional({
    enum: PRODUCT_TYPES,
    enumName: 'ProductType',
    description:
      '최상위 분류는 필수입니다. 하위 분류는 생략하면 부모 종류를 상속하며 다른 종류를 지정할 수 없습니다.',
    example: 'COSMETIC',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(PRODUCT_TYPES)
  productType?: ProductType;
  @ApiProperty({
    description: '같은 부모 아래에서 고유해야 하는 1~100자의 이름입니다.',
    example: '틴트',
    maxLength: 100,
  })
  @IsString()
  name!: string;
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '미지정 시 대분류',
  })
  @IsOptional()
  @IsUUID('4')
  parentId?: string | null;
  @ApiPropertyOptional({
    description: '같은 부모 아래에서 작은 값부터 표시합니다.',
    minimum: 0,
    maximum: 2147483647,
    default: 1000,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
