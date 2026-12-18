import { AdminEndpoint } from '../../app/http/admin-endpoint';
import { Body, Post, UseGuards, UseFilters } from '@nestjs/common';
import {
  ApiOperation,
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
  constructor(private readonly useCase: AdminProductUseCase) {}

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
}
