import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsUUID,
  IsInt,
  Min,
  Max,
  IsIn,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  PRODUCT_TYPES,
  type ProductType,
} from '../../product-category/application';
import { CursorPageQuery } from '../../app/http/pagination.dto';
import {
  ApiResponse,
  CursorPageResponse,
} from '../../app/http/success-response';
export class CatalogPageRequest extends CursorPageQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '한 페이지의 최대 항목 수',
    default: 20,
    minimum: 1,
    maximum: 50,
  })
  @IsInt()
  @Min(1)
  @Max(50)
  override limit = 20;
}
export class CatalogSearchRequest extends CatalogPageRequest {
  @ApiPropertyOptional({
    type: String,
    description: '브랜드명 또는 상품명 일부. 앞뒤 공백 제거 후 최대 200자',
    maxLength: 200,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[^\0]{0,200}$/u)
  query = '';
  @ApiPropertyOptional({ description: '브랜드 ID', format: 'uuid' })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID('4')
  brandId?: string;
  @ApiPropertyOptional({
    description: '하위 분류까지 포함할 분류 ID',
    format: 'uuid',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID('4')
  categoryId?: string;
  @ApiPropertyOptional({ description: '화장품 또는 기기', enum: PRODUCT_TYPES })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(PRODUCT_TYPES)
  productType?: ProductType;
}
@ApiSchema({ description: '브랜드 또는 분류의 식별 정보입니다.' })
class CatalogLabelDto {
  @ApiProperty({ description: '식별자', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '현재 이름' }) name!: string;
}
@ApiSchema({ description: '등록 태그로 선택 가능한 상품 옵션입니다.' })
class CatalogVariantDto {
  @ApiProperty({
    description: '태그의 productVariantId로 전달하는 옵션 ID',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '옵션명. 기본 옵션이면 null',
    type: String,
    nullable: true,
  })
  name!: string | null;
  @ApiProperty({ description: '색상이나 용량을 구분하지 않는 기본 옵션 여부' })
  isDefault!: boolean;
  @ApiProperty({
    description: '원 단위 정가. 미정이면 null',
    type: Number,
    nullable: true,
    minimum: 0,
  })
  price!: number | null;
}
@ApiSchema({ description: '상품을 고르기 위한 요약 정보입니다.' })
class CatalogSummaryDto {
  @ApiProperty({ description: '상품 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '상품명' }) name!: string;
  @ApiProperty({ description: '등록 브랜드', type: CatalogLabelDto })
  brand!: CatalogLabelDto;
  @ApiProperty({ description: '상품의 최하위 분류', type: CatalogLabelDto })
  category!: CatalogLabelDto;
  @ApiProperty({ description: '상품 종류', enum: PRODUCT_TYPES })
  productType!: ProductType;
  @ApiProperty({
    description: '300초간 유효한 대표 사진 주소. 사진 누락 시 null',
    type: String,
    nullable: true,
  })
  coverImageUrl!: string | null;
  @ApiProperty({ description: '선택 가능한 옵션 수', minimum: 1 })
  variantCount!: number;
  @ApiProperty({
    description:
      '활성 옵션이 하나이면 바로 선택할 수 있는 옵션. 여러 개면 null',
    type: CatalogVariantDto,
    nullable: true,
  })
  soleVariant!: CatalogVariantDto | null;
}
@ApiSchema({ description: '등록 순서로 제공되는 상품 사진입니다.' })
class CatalogImageDto {
  @ApiProperty({ description: '사진 ID', format: 'uuid' }) id!: string;
  @ApiProperty({
    description: '300초간 유효한 사진 주소. 키 오류 시 null',
    type: String,
    nullable: true,
  })
  url!: string | null;
}
@ApiSchema({ description: '상품 설명과 전체 사진 및 분류 경로입니다.' })
class CatalogDetailDto extends CatalogSummaryDto {
  @ApiProperty({
    description: '상품 설명. 미등록 시 null',
    type: String,
    nullable: true,
  })
  description!: string | null;
  @ApiProperty({
    description: '최상위부터 현재 분류까지의 경로',
    type: [CatalogLabelDto],
  })
  categoryPath!: CatalogLabelDto[];
  @ApiProperty({ description: '등록순 사진 목록', type: [CatalogImageDto] })
  images!: CatalogImageDto[];
}
@ApiSchema({ description: '상품 검색 결과입니다.' })
export class CatalogProductPage extends CursorPageResponse(CatalogSummaryDto) {}
@ApiSchema({ description: '선택 가능한 상품의 상세입니다.' })
export class CatalogProductResponse extends ApiResponse(CatalogDetailDto) {}
@ApiSchema({ description: '선택 가능한 옵션 목록입니다.' })
export class CatalogVariantPage extends CursorPageResponse(CatalogVariantDto) {}
