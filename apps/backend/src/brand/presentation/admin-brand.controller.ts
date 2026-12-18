import { AdminEndpoint } from '../../app/http/admin-endpoint';
import { uuidParam } from '../../app/http/validation';
import {
  Body,
  Delete,
  HttpCode,
  Param,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  AdminBrandUseCase,
  CreateBrandCommand,
  UpdateBrandCommand,
  DeleteBrandCommand,
} from '../application';
import { BrandErrorFilter } from './brand-error.filter';
import { CreateBrandRequest } from './dto/create-brand.request';
import { UpdateBrandRequest } from './dto/update-brand.request';
import { BrandApiResponse } from './dto/brand.response';

@ApiTags('admin-brands')
@ApiSecurity('adminSession')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiBadRequestResponse({ description: '입력 오류' })
@ApiServiceUnavailableResponse({ description: 'DB 미설정' })
@UseGuards(DatabaseGuard)
@UseFilters(BrandErrorFilter)
@AdminEndpoint('brands')
export class AdminBrandController {
  constructor(private readonly brands: AdminBrandUseCase) {}

  @Post()
  @ApiCreatedResponse({ type: BrandApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
  @ApiOperation({
    summary: '브랜드 등록',
    description:
      '상품과 회원 선호 목록에서 사용할 브랜드를 추가합니다. 이름 앞뒤 공백을 제거한 후 중복되면 409를 반환합니다.',
  })
  async createAdminBrand(
    @Body() body: CreateBrandRequest,
  ): Promise<BrandApiResponse> {
    return {
      data: await this.brands.create(
        new CreateBrandCommand(body.name, body.sortOrder),
      ),
    };
  }

  @Patch(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: BrandApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
  @ApiNotFoundResponse({ description: '브랜드 없음' })
  @ApiOperation({
    summary: '브랜드 수정',
    description:
      '이름 또는 표시 순서를 변경합니다. 기존 게시글 태그에 저장한 작성 당시 브랜드명은 유지됩니다.',
  })
  async updateAdminBrand(
    @Param('id', uuidParam('id')) id: string,
    @Body() body: UpdateBrandRequest,
  ): Promise<BrandApiResponse> {
    return {
      data: await this.brands.update(
        new UpdateBrandCommand(id, body.name, body.sortOrder),
      ),
    };
  }

  @Delete(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제 완료' })
  @ApiConflictResponse({ description: '사용자가 선택 중인 브랜드' })
  @ApiNotFoundResponse({ description: '브랜드 없음' })
  @ApiOperation({
    summary: '브랜드 삭제',
    description:
      '선호 브랜드로 선택됐거나 상품이 연결된 브랜드는 삭제할 수 없습니다. 409이면 연결 상태를 확인하세요.',
  })
  deleteAdminBrand(@Param('id', uuidParam('id')) id: string): Promise<void> {
    return this.brands.remove(new DeleteBrandCommand(id));
  }
}
