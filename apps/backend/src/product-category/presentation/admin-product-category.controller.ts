import {
  Body,
  Controller,
  Post,
  UseGuards,
  UseFilters,
  Get,
} from '@nestjs/common';
import {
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
import { AdminApiKeyGuard } from '../../app/admin-api-key.guard';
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
@ApiSecurity('adminApiKey')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiServiceUnavailableResponse({ description: '관리자 키 또는 DB 미설정' })
@UseGuards(AdminApiKeyGuard, DatabaseGuard)
@UseFilters(ProductCategoryErrorFilter)
@Controller('admin/product-categories')
export class AdminProductCategoryController {
  constructor(private readonly useCase: AdminProductCategoryUseCase) {}
  @Get()
  @ApiOkResponse({ type: ProductCategoryListResponse })
  async listAdminProductCategories(): Promise<ProductCategoryListResponse> {
    return { data: await this.useCase.list() };
  }
  @Post()
  @ApiCreatedResponse({ type: ProductCategoryApiResponse })
  @ApiBadRequestResponse({ description: '입력 오류' })
  @ApiNotFoundResponse({ description: '참조 대상 없음' })
  @ApiConflictResponse({ description: '이름 중복 또는 카테고리 상태 충돌' })
  async createAdminProductCategory(
    @Body() body: CreateProductCategoryRequest,
  ): Promise<ProductCategoryApiResponse> {
    return {
      data: await this.useCase.create(
        new CreateProductCategoryCommand(
          body.name,
          body.parentId,
          body.sortOrder,
        ),
      ),
    };
  }
}
