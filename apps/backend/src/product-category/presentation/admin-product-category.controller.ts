import { uuidParam } from '../../app/http/validation';
import {
  CategoryVersionRequest,
  UpdateCategoryRequest,
  UpdatedCategoryResponse,
} from './dto/update-category.dto';
import { AdminEndpoint } from '../../app/http/admin-endpoint';
import {
  Body,
  Patch,
  Param,
  Delete,
  Query,
  HttpCode,
  Post,
  UseGuards,
  UseFilters,
  Get,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiNoContentResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  AdminProductCategoryUseCase,
  CreateProductCategoryCommand,
} from '../application';
import { CreateProductCategoryRequest } from './dto/create-product-category.request';
import {
  ProductCategoryApiResponse,
  ProductCategoryListResponse,
} from './dto/product-category.response';
import { ProductCategoryErrorFilter } from './product-category-error.filter';

@ApiTags('admin-product-categories')
@ApiSecurity('adminSession')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiServiceUnavailableResponse({ description: 'DB 미설정' })
@UseGuards(DatabaseGuard)
@UseFilters(ProductCategoryErrorFilter)
@AdminEndpoint('product-categories')
export class AdminProductCategoryController {
  constructor(private readonly useCase: AdminProductCategoryUseCase) {}
  @Get()
  @ApiOkResponse({ type: ProductCategoryListResponse })
  @ApiOperation({
    summary: '상품 분류 목록 조회',
    description:
      '부모 다음에 하위 항목이 이어지는 목록입니다. parentId와 depth로 트리를 구성하고 상품 등록에는 isEffectivelyActive와 isLeaf가 모두 true인 항목을 선택하세요.',
  })
  async listAdminProductCategories(): Promise<ProductCategoryListResponse> {
    return { data: await this.useCase.list() };
  }
  @Post()
  @ApiCreatedResponse({ type: ProductCategoryApiResponse })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiNotFoundResponse({ description: '참조 대상 없음' })
  @ApiConflictResponse({ description: '이름 중복 또는 카테고리 상태 충돌' })
  @ApiOperation({
    summary: '상품 분류 등록',
    description:
      '최상위는 productType이 필수이고 하위는 부모의 종류를 상속합니다. 최대 3단계이며 상위 경로가 비활성인 분류, 비활성 분류나 상품이 연결된 분류에는 하위를 만들 수 없습니다. 같은 부모 아래 이름 중복은 409입니다.',
  })
  async createAdminProductCategory(
    @Body() body: CreateProductCategoryRequest,
  ): Promise<ProductCategoryApiResponse> {
    return {
      data: await this.useCase.create(
        new CreateProductCategoryCommand(
          body.name,
          body.parentId,
          body.sortOrder,
          body.productType,
        ),
      ),
    };
  }

  @Patch(':categoryId')
  @ApiParam({
    name: 'categoryId',
    format: 'uuid',
    description: '수정할 분류 ID',
  })
  @ApiOperation({
    summary: '상품 분류 수정',
    description:
      '목록에서 읽은 version과 바꿀 이름, 표시 순서 또는 자체 활성 여부를 보냅니다. 하위 설정은 유지됩니다.',
  })
  @ApiOkResponse({ type: UpdatedCategoryResponse })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiNotFoundResponse({ description: '존재하지 않는 분류' })
  @ApiConflictResponse({ description: '버전, 이름 또는 경로 충돌' })
  async updateAdminProductCategory(
    @Param('categoryId', uuidParam('categoryId')) id: string,
    @Body() body: UpdateCategoryRequest,
  ): Promise<UpdatedCategoryResponse> {
    return { data: await this.useCase.update(id, body) };
  }
  @Delete(':categoryId')
  @HttpCode(204)
  @ApiParam({
    name: 'categoryId',
    format: 'uuid',
    description: '삭제할 분류 ID',
  })
  @ApiOperation({
    summary: '상품 분류 삭제',
    description:
      '목록의 version을 쿼리로 전달합니다. 자체 비활성 상태이며 모든 상태의 직속 자식과 연결 상품이 없어야 합니다.',
  })
  @ApiNoContentResponse({ description: '삭제 완료' })
  @ApiBadRequestResponse({ description: '잘못된 ID 또는 버전' })
  @ApiNotFoundResponse({ description: '존재하지 않는 분류' })
  @ApiConflictResponse({ description: '편집 충돌 또는 삭제 조건 미충족' })
  deleteAdminProductCategory(
    @Param('categoryId', uuidParam('categoryId')) id: string,
    @Query() query: CategoryVersionRequest,
  ) {
    return this.useCase.remove(id, query.version);
  }
}
