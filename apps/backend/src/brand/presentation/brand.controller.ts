import { cursorPage } from '../../app/http/success-response';
import { encodeBrandCursor, decodeBrandCursor } from './brand-cursor';
import { SearchBrandsRequest } from './dto/search-brands.request';
import { Query, Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import { BrandUseCase } from '../application';
import { BrandPageResponse } from './dto/brand-page.response';

@ApiTags('brands')
@Controller('brands')
@UseGuards(DatabaseGuard)
export class BrandController {
  constructor(private readonly brands: BrandUseCase) {}
  @Get()
  @ApiOkResponse({ type: BrandPageResponse })
  @ApiServiceUnavailableResponse({ description: 'DB 미설정' })
  @ApiBadRequestResponse({ description: '검색어나 페이지 입력 오류' })
  async searchBrands(
    @Query() request: SearchBrandsRequest,
  ): Promise<BrandPageResponse> {
    const query = request.query?.trim() ?? '';
    const after = request.cursor
      ? decodeBrandCursor(request.cursor, query)
      : undefined;
    const rows = await this.brands.search({
      query,
      after,
      fetchLimit: request.limit + 1,
    });
    return cursorPage(rows, request.limit, (item) =>
      encodeBrandCursor(item, query),
    );
  }
}
