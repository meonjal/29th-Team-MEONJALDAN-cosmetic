import {
  UpdateProductRequest,
  UpdatedProductResponse,
} from './dto/update-product.dto';
import { uuidParam } from '../../app/http/validation';
import { ApiHttpException } from '../../app/http/error-response';
import {
  AdminProductSearchRequest,
  AdminProductPage,
  AdminProductDetailResponse,
} from './admin-product-query.dto';
import {
  adminProductScope,
  productCursor,
  encodeCatalogCursor,
} from './catalog-cursor';
import { AdminEndpoint } from '../../app/http/admin-endpoint';
import {
  Body,
  Get,
  Header,
  Query,
  Param,
  Post,
  Patch,
  UseGuards,
  UseFilters,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiOkResponse,
  ApiParam,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  AdminProductUseCase,
  AdminProductQueryUseCase,
  IssueProductImageCommand,
  CreateProductCommand,
} from '../application';
import {
  CreateProductRequest,
  ProductUploadRequest,
} from './dto/create-product.request';
import {
  ProductApiResponse,
  ProductUploadApiResponse,
} from './dto/product.response';
import { ProductErrorFilter } from './product-error.filter';

@ApiTags('admin-products')
@ApiSecurity('adminSession')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiServiceUnavailableResponse({
  description: 'DB 또는 이미지 저장소 미설정',
})
@UseGuards(DatabaseGuard)
@UseFilters(ProductErrorFilter)
@AdminEndpoint('products')
export class AdminProductController {
  constructor(
    private readonly useCase: AdminProductUseCase,
    private readonly read: AdminProductQueryUseCase,
  ) {}

  @Post('image-upload-urls')
  @ApiCreatedResponse({ type: ProductUploadApiResponse })
  @ApiBadRequestResponse({ description: '이미지 형식 또는 크기 오류' })
  @ApiOperation({
    summary: '상품 이미지 업로드 URL 발급',
    description:
      '파일마다 발급받은 uploadUrl에 같은 Content-Type으로 바이너리를 직접 PUT하세요. 최대 10 MiB이며 PUT 성공 후 objectKey를 상품 등록의 images에 전달합니다.',
  })
  async issueAdminProductImageUpload(
    @Body() body: ProductUploadRequest,
  ): Promise<ProductUploadApiResponse> {
    return {
      data: await this.useCase.issueUpload(
        new IssueProductImageCommand(body.contentType, body.contentLength),
      ),
    };
  }
  @Post()
  @ApiCreatedResponse({ type: ProductApiResponse })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiNotFoundResponse({ description: '참조 대상 없음' })
  @ApiConflictResponse({ description: '이름 중복 또는 카테고리 상태 충돌' })
  @ApiOperation({
    summary: '상품과 옵션 및 이미지 등록',
    description:
      '기존 브랜드와 활성 최하위 분류를 선택하고 이미지 PUT을 먼저 완료하세요. 옵션과 이미지는 각각 하나 이상 필요합니다. 옵션이 없으면 name을 생략한 단일 옵션을 보내세요. 가격은 옵션별 원 단위이며 게시글 태그에는 variants의 id를 사용합니다.',
  })
  async createAdminProduct(
    @Body() body: CreateProductRequest,
  ): Promise<ProductApiResponse> {
    return { data: await this.useCase.create(new CreateProductCommand(body)) };
  }
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '관리자 상품 목록 및 검색',
    description:
      '전체 상태의 상품을 등록 최신순으로 조회합니다. 상품명과 ID, 브랜드, 하위 분류 포함 분류, 상태를 모두 만족하는 상품을 반환합니다.',
  })
  @ApiOkResponse({ type: AdminProductPage })
  @ApiBadRequestResponse({ description: '검색 조건 또는 커서 오류' })
  async listAdminProducts(
    @Query() page: AdminProductSearchRequest,
  ): Promise<AdminProductPage> {
    const filters = {
      query: page.query,
      productId: page.productId?.toLowerCase(),
      brandId: page.brandId?.toLowerCase(),
      categoryId: page.categoryId?.toLowerCase(),
      status: page.status,
    };
    const scope = adminProductScope(filters);
    const { items, next } = await this.read.list({
      ...filters,
      limit: page.limit,
      after: page.cursor ? productCursor(scope, page.cursor) : undefined,
    });
    return {
      data: items,
      pagination: {
        nextCursor: next ? encodeCatalogCursor(scope, next) : null,
      },
    };
  }
  @Get(':productId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '관리자 상품 상세 조회',
    description:
      '전체 옵션과 사진, 회원의 신규 상품 태그 선택 가능 여부와 제한 사유를 확인합니다.',
  })
  @ApiParam({
    name: 'productId',
    format: 'uuid',
    description: '조회할 상품 ID',
  })
  @ApiOkResponse({ type: AdminProductDetailResponse })
  @ApiBadRequestResponse({ description: '잘못된 상품 ID' })
  @ApiNotFoundResponse({ description: '존재하지 않는 상품' })
  async getAdminProduct(
    @Param('productId', uuidParam('productId')) id: string,
  ): Promise<AdminProductDetailResponse> {
    const data = await this.read.detail(id);
    if (!data)
      throw new ApiHttpException(
        404,
        'PRODUCT_NOT_FOUND',
        '상품을 찾을 수 없습니다.',
      );
    return { data };
  }

  @Patch(':productId')
  @ApiOperation({
    summary: '관리자 상품 수정 및 상태 변경',
    description:
      '상세의 version과 바꿀 항목을 보냅니다. 옵션 및 사진은 최종 전체 배열입니다. 버전 충돌 시 상세를 다시 확인하세요.',
  })
  @ApiParam({
    name: 'productId',
    format: 'uuid',
    description: '수정할 상품 ID',
  })
  @ApiOkResponse({ type: UpdatedProductResponse })
  @ApiBadRequestResponse({ description: '입력, 옵션 또는 사진 오류' })
  @ApiNotFoundResponse({ description: '상품 또는 분류 누락' })
  @ApiConflictResponse({
    description: '편집 충돌, 허용하지 않는 전환 또는 공개 조건 미충족',
  })
  async updateAdminProduct(
    @Param('productId', uuidParam('productId')) id: string,
    @Body() body: UpdateProductRequest,
  ): Promise<UpdatedProductResponse> {
    return { data: await this.useCase.update(id, body) };
  }
}
