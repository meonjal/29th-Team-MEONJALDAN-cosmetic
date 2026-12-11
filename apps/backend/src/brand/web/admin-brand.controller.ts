import { uuidParam } from '../../app/http/validation';
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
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
import { AdminApiKeyGuard } from '../../app/admin-api-key.guard';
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
@ApiSecurity('adminApiKey')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiBadRequestResponse({ description: '입력 오류' })
@ApiServiceUnavailableResponse({ description: '관리자 키 또는 DB 미설정' })
@UseGuards(AdminApiKeyGuard, DatabaseGuard)
@UseFilters(BrandErrorFilter)
@Controller('admin/brands')
export class AdminBrandController {
  constructor(private readonly brands: AdminBrandUseCase) {}

  @Post()
  @ApiCreatedResponse({ type: BrandApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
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
  deleteAdminBrand(@Param('id', uuidParam('id')) id: string): Promise<void> {
    return this.brands.remove(new DeleteBrandCommand(id));
  }
}
