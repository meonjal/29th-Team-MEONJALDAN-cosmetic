import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Min,
  Max,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { ApiResponse } from '../../../app/http/success-response';
import {
  PRODUCT_STATUSES,
  type ProductStatus,
  type ProductPatch,
} from '../../application';

const supplied = (_: unknown, value: unknown) => value !== undefined;
@ApiSchema({
  description: '기존 옵션은 ID를 유지하고 신규 옵션은 ID를 생략합니다.',
})
class EditVariantRequest {
  @ApiPropertyOptional({ description: '기존 옵션 ID', format: 'uuid' })
  @ValidateIf(supplied)
  @IsUUID('4')
  id?: string;
  @ApiProperty({
    description: '옵션명. 기본 옵션은 기본으로 지정합니다.',
    maxLength: 100,
  })
  @IsString()
  @Matches(/^[^\0]+$/u)
  name!: string;
  @ApiProperty({
    description: '정가(원). 미정은 null',
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 2147483647,
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  price!: number | null;
  @ApiProperty({ description: '기본 옵션 여부. 기존 값은 변경 불가' })
  @IsBoolean()
  isDefault!: boolean;
  @ApiProperty({ description: '옵션 선택 허용 여부' })
  @IsBoolean()
  isActive!: boolean;
}
@ApiSchema({
  description: '기존 사진 ID와 신규 업로드 키 중 하나만 사용합니다.',
})
class EditImageRequest {
  @ApiPropertyOptional({ description: '유지할 사진 ID', format: 'uuid' })
  @ValidateIf(supplied)
  @IsUUID('4')
  id?: string;
  @ApiPropertyOptional({ description: '새로 업로드한 상품 사진 키' })
  @ValidateIf(supplied)
  @IsString()
  objectKey?: string;
}
@ApiSchema({ description: '상품 편집 버전과 변경할 필드만 보냅니다.' })
export class UpdateProductRequest implements ProductPatch {
  @ApiProperty({
    description: '관리자 상세에서 읽은 편집 버전',
    format: 'uuid',
  })
  @IsUUID('4')
  version!: string;
  @ApiPropertyOptional({ description: '상품명', maxLength: 200 })
  @ValidateIf(supplied)
  @IsString()
  name?: string;
  @ApiPropertyOptional({
    description: '설명. null이나 공백으로 삭제',
    type: String,
    nullable: true,
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  description?: string | null;
  @ApiPropertyOptional({
    description: '같은 종류의 활성 최하위 분류',
    format: 'uuid',
  })
  @ValidateIf(supplied)
  @IsUUID('4')
  categoryId?: string;
  @ApiPropertyOptional({
    description: '목표 상태. 단종 후 비활성으로만 복구 가능',
    enum: PRODUCT_STATUSES,
  })
  @ValidateIf(supplied)
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
  @ApiPropertyOptional({
    description: '비활성 포함 전체 옵션을 표시 순서대로 지정',
    type: [EditVariantRequest],
    minItems: 1,
    maxItems: 500,
  })
  @ValidateIf(supplied)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => EditVariantRequest)
  variants?: EditVariantRequest[];
  @ApiPropertyOptional({
    description: '최종 사진 목록. 첫 사진이 대표',
    type: [EditImageRequest],
    minItems: 1,
    maxItems: 20,
  })
  @ValidateIf(supplied)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => EditImageRequest)
  images?: EditImageRequest[];
}
@ApiSchema({ description: '저장한 상품의 최신 편집 버전입니다.' })
class UpdatedProduct {
  @ApiProperty({ description: '상품 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '저장 후 편집 버전', format: 'uuid' })
  version!: string;
  @ApiProperty({ description: '마지막 변경 시각', format: 'date-time' })
  updatedAt!: string;
}
@ApiSchema({ description: '관리자 상품 편집 결과입니다.' })
export class UpdatedProductResponse extends ApiResponse(UpdatedProduct) {}
