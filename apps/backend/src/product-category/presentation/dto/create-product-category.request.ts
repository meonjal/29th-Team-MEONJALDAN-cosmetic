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
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  @ApiProperty({ example: '틴트', maxLength: 100 }) @IsString() name!: string;
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '미지정 시 대분류',
  })
  @IsOptional()
  @IsUUID('4')
  parentId?: string | null;
  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647, default: 1000 })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
