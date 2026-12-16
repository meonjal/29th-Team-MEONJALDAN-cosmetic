import { Body, Controller, Post, UseGuards, UseFilters } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminApiKeyGuard } from '../../app/admin-api-key.guard';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  AdminProductUseCase,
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
@ApiSecurity('adminApiKey')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiServiceUnavailableResponse({
  description: '관리자 키, DB 또는 이미지 저장소 미설정',
})
@UseGuards(AdminApiKeyGuard, DatabaseGuard)
@UseFilters(ProductErrorFilter)
@Controller('admin/products')
export class AdminProductController {
  constructor(private readonly useCase: AdminProductUseCase) {}

  @Post('image-upload-urls')
  @ApiCreatedResponse({ type: ProductUploadApiResponse })
  @ApiBadRequestResponse({ description: '이미지 형식 또는 크기 오류' })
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
  async createAdminProduct(
    @Body() body: CreateProductRequest,
  ): Promise<ProductApiResponse> {
    return { data: await this.useCase.create(new CreateProductCommand(body)) };
  }
}
