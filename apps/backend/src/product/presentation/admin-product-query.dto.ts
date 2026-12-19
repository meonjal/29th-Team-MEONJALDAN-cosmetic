import {
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
  OmitType,
} from '@nestjs/swagger';
import { IsIn, IsUUID, ValidateIf, IsString, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  PRODUCT_TYPES,
  type ProductType,
} from '../../product-category/application';
import {
  PRODUCT_STATUSES,
  SELECTION_BLOCK_REASONS,
  type ProductStatus,
  type SelectionBlockReason,
} from '../application';
import {
  ApiResponse,
  CursorPageResponse,
} from '../../app/http/success-response';
import { CatalogSearchRequest } from './catalog.dto';
import { ProductVariantResponse } from './dto/product.response';

export class AdminProductSearchRequest extends OmitType(CatalogSearchRequest, [
  'productType',
  'query',
] as const) {
  @ApiPropertyOptional({
    description: '상품명 일부. 앞뒤 공백 제거 후 최대 200자',
    type: String,
    maxLength: 200,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[^\0]{0,200}$/u)
  query = '';
  @ApiPropertyOptional({ description: '일치하는 상품 ID', format: 'uuid' })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID('4')
  productId?: string;
  @ApiPropertyOptional({
    description: '상품 상태. 생략 시 모든 상태',
    enum: PRODUCT_STATUSES,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(PRODUCT_STATUSES)
  status?: ProductStatus;
}
@ApiSchema({ description: '상위부터 연결 분류까지의 각 단계입니다.' })
class AdminCategoryStep {
  @ApiProperty({ description: '분류 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '분류명' }) name!: string;
  @ApiProperty({ description: '해당 단계의 활성 여부' }) isActive!: boolean;
}
@ApiSchema({ description: '관리자가 확인할 상품 요약입니다.' })
class AdminProductSummaryDto {
  @ApiProperty({ description: '상품 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '상품명' }) name!: string;
  @ApiProperty({ description: '상품 상태', enum: PRODUCT_STATUSES })
  status!: ProductStatus;
  @ApiProperty({ description: '브랜드 ID', format: 'uuid' }) brandId!: string;
  @ApiProperty({
    description: '브랜드명. 참조 누락 시 null',
    type: String,
    nullable: true,
  })
  brandName!: string | null;
  @ApiProperty({ description: '연결 분류 ID', format: 'uuid' })
  categoryId!: string;
  @ApiProperty({
    description: '상품 종류. 잘못된 경로는 null',
    type: String,
    enum: PRODUCT_TYPES,
    nullable: true,
  })
  productType!: ProductType | null;
  @ApiProperty({
    description: '비활성 단계 포함 분류 경로',
    type: [AdminCategoryStep],
  })
  categoryPath!: AdminCategoryStep[];
  @ApiProperty({
    description: '대표 사진 주소. 누락 시 null',
    type: String,
    nullable: true,
  })
  coverImageUrl!: string | null;
  @ApiProperty({ description: '전체 옵션 수' }) variantCount!: number;
  @ApiProperty({ description: '활성 옵션 수' }) activeVariantCount!: number;
  @ApiProperty({ description: '상품 등록 시각', format: 'date-time' })
  createdAt!: string;
  @ApiProperty({ description: '상품 수정 시각', format: 'date-time' })
  updatedAt!: string;
}
@ApiSchema({ description: '관리자 조회용 상품 옵션입니다.' })
class AdminVariantDto extends ProductVariantResponse {
  @ApiProperty({ description: '옵션 활성 여부' }) isActive!: boolean;
}
@ApiSchema({ description: '관리자 조회용 상품 사진입니다.' })
class AdminImageDto {
  @ApiProperty({ description: '사진 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '표시 순서' }) sortOrder!: number;
  @ApiProperty({
    description: '300초간 유효한 사진 주소. 키 오류 시 null',
    type: String,
    nullable: true,
  })
  url!: string | null;
}
@ApiSchema({ description: '상품 등록 정보와 신규 태그 선택 가능 여부입니다.' })
class AdminProductDetailDto extends AdminProductSummaryDto {
  @ApiProperty({ description: '저장 시 비교할 상품 편집 버전', format: 'uuid' })
  version!: string;
  @ApiProperty({ description: '상품 설명', type: String, nullable: true })
  description!: string | null;
  @ApiProperty({ description: '사진 목록', type: [AdminImageDto] })
  images!: AdminImageDto[];
  @ApiProperty({
    description: '비활성 포함 옵션 목록',
    type: [AdminVariantDto],
  })
  variants!: AdminVariantDto[];
  @ApiProperty({ description: '회원이 신규 태그로 선택할 수 있는지 여부' })
  isSelectable!: boolean;
  @ApiProperty({
    description: '신규 선택 제한 사유. 가능하면 빈 배열',
    enum: SELECTION_BLOCK_REASONS,
    isArray: true,
  })
  selectionBlockReasons!: SelectionBlockReason[];
}
@ApiSchema({ description: '관리자 상품 검색 결과입니다.' })
export class AdminProductPage extends CursorPageResponse(
  AdminProductSummaryDto,
) {}
@ApiSchema({ description: '관리자 상품 상세 조회 결과입니다.' })
export class AdminProductDetailResponse extends ApiResponse(
  AdminProductDetailDto,
) {}
