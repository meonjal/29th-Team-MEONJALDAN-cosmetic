import {
  Controller,
  Get,
  UseGuards,
  Header,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiOperation,
  ApiOkResponse,
  ApiParam,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import { SessionGuard } from '../../auth/presentation/session.guard';
import { StorageUnavailable } from '../../storage/application';
import { uuidParam } from '../../app/http/validation';
import { ApiHttpException } from '../../app/http/error-response';
import {
  ListCatalogProductsUseCase,
  ListCatalogProductVariantsUseCase,
  GetCatalogProductUseCase,
  CatalogError,
} from '../application';
import {
  CatalogProductPage,
  CatalogProductResponse,
  CatalogVariantPage,
  CatalogPageRequest,
  CatalogSearchRequest,
} from './catalog.dto';
import {
  encodeCatalogCursor,
  productCursor,
  variantCursor,
  searchScope,
  variantScope,
} from './catalog-cursor';

function handle(error: unknown): never {
  if (error instanceof CatalogError)
    throw new ApiHttpException(
      error.code === 'CATALOG_FILTER_MISMATCH' ? 400 : 404,
      error.code,
      error.message,
    );
  if (error instanceof StorageUnavailable)
    throw new ApiHttpException(
      503,
      'STORAGE_UNAVAILABLE',
      '상품 사진 주소를 발급할 수 없습니다.',
    );
  throw error;
}
@Controller('catalog/products')
@UseGuards(DatabaseGuard, SessionGuard)
@ApiTags('catalog')
@ApiCookieAuth('session')
@ApiBadRequestResponse({ description: '조회 조건 오류' })
@ApiNotFoundResponse({ description: '선택할 수 없는 상품, 브랜드 또는 분류' })
@ApiUnauthorizedResponse({ description: '회원 로그인 필요' })
@ApiServiceUnavailableResponse({ description: 'DB 또는 저장소 이용 불가' })
export class CatalogController {
  constructor(
    private readonly products: ListCatalogProductsUseCase,
    private readonly details: GetCatalogProductUseCase,
    private readonly options: ListCatalogProductVariantsUseCase,
  ) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '상품 검색 및 브랜드별 목록 조회',
    description:
      '회원이 상품명·브랜드명과 종류·분류·브랜드 조건으로 활성 상품을 최신 등록순으로 조회합니다. 다음 요청에는 같은 조건과 nextCursor를 전달합니다.',
  })
  @ApiOkResponse({ type: CatalogProductPage })
  async listCatalogProducts(
    @Query() page: CatalogSearchRequest,
  ): Promise<CatalogProductPage> {
    const filters = {
      query: page.query,
      brandId: page.brandId?.toLowerCase(),
      categoryId: page.categoryId?.toLowerCase(),
      productType: page.productType,
    };
    const scope = searchScope(filters);
    const { items, next } = await this.products
      .list({
        ...filters,
        limit: page.limit,
        after: page.cursor ? productCursor(scope, page.cursor) : undefined,
      })
      .catch(handle);
    return {
      data: items,
      pagination: {
        nextCursor: next ? encodeCatalogCursor(scope, next) : null,
      },
    };
  }
  @Get(':productId')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'productId', format: 'uuid', description: '상품 ID' })
  @ApiOperation({
    summary: '상품 상세 조회',
    description: '회원이 태그할 상품의 사진과 설명, 분류 경로를 확인합니다.',
  })
  @ApiOkResponse({ type: CatalogProductResponse })
  async getCatalogProduct(
    @Param('productId', uuidParam('productId')) id: string,
  ): Promise<CatalogProductResponse> {
    return { data: await this.details.detail(id).catch(handle) };
  }
  @Get(':productId/variants')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'productId', format: 'uuid', description: '상품 ID' })
  @ApiOperation({
    summary: '상품 옵션 조회',
    description:
      '회원이 등록 순서대로 활성 옵션을 조회합니다. 선택한 옵션 ID를 게시글 태그에 사용하세요.',
  })
  @ApiOkResponse({ type: CatalogVariantPage })
  async listCatalogProductVariants(
    @Param('productId', uuidParam('productId')) productId: string,
    @Query() page: CatalogPageRequest,
  ): Promise<CatalogVariantPage> {
    const scope = variantScope(productId.toLowerCase());
    const { items, next } = await this.options
      .variants({
        productId,
        limit: page.limit,
        after: page.cursor ? variantCursor(scope, page.cursor) : undefined,
      })
      .catch(handle);
    return {
      data: items,
      pagination: {
        nextCursor: next ? encodeCatalogCursor(scope, next) : null,
      },
    };
  }
}
