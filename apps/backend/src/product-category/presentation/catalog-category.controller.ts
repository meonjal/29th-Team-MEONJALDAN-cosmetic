import { Controller, Get, UseGuards, Header, Query } from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiOperation,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
  ApiSchema,
  ApiPropertyOptional,
  ApiProperty,
} from '@nestjs/swagger';
import { IsIn, ValidateIf } from 'class-validator';
import { DatabaseGuard } from '../../app/persistence.module';
import { SessionGuard } from '../../auth/presentation/session.guard';
import { ApiResponse } from '../../app/http/success-response';
import {
  PRODUCT_TYPES,
  type ProductType,
  ListCatalogProductCategoriesUseCase,
} from '../application';

class CatalogCategoryRequest {
  @ApiPropertyOptional({
    description: '상품 종류. 생략하면 전체 분류',
    enum: PRODUCT_TYPES,
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(PRODUCT_TYPES)
  productType?: ProductType;
}
@ApiSchema({ description: '활성 상태인 분류 경로의 항목입니다.' })
class CatalogCategoryDto {
  @ApiProperty({ description: '분류 ID', format: 'uuid' }) id!: string;
  @ApiProperty({
    description: '상위 분류 ID. 최상위는 null',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  parentId!: string | null;
  @ApiProperty({ description: '분류명' }) name!: string;
  @ApiProperty({ description: '상품 종류', enum: PRODUCT_TYPES })
  productType!: ProductType;
  @ApiProperty({ description: '분류 깊이', minimum: 1, maximum: 3 })
  depth!: number;
  @ApiProperty({ description: '비활성 하위 분류도 없는 말단 여부' })
  isLeaf!: boolean;
}
@ApiSchema({ description: '부모 다음에 자식이 나오는 분류 목록입니다.' })
class CatalogCategoriesResponse extends ApiResponse([CatalogCategoryDto]) {}
@Controller('catalog/product-categories')
@UseGuards(DatabaseGuard, SessionGuard)
@ApiTags('catalog')
@ApiCookieAuth('session')
export class CatalogCategoryController {
  constructor(
    private readonly categories: ListCatalogProductCategoriesUseCase,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '회원 상품 분류 조회',
    description:
      '로그인한 회원이 상품 종류별로 활성 분류를 한 번에 조회합니다. 상위 분류로 검색하면 하위 분류 상품도 포함됩니다.',
  })
  @ApiOkResponse({ type: CatalogCategoriesResponse })
  @ApiBadRequestResponse({ description: '잘못된 상품 종류' })
  @ApiUnauthorizedResponse({ description: '회원 로그인 필요' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  async listCatalogProductCategories(
    @Query() query: CatalogCategoryRequest,
  ): Promise<CatalogCategoriesResponse> {
    return { data: await this.categories.list(query.productType) };
  }
}
