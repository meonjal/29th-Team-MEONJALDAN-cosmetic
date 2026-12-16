import { cursorPage } from '../../app/http/success-response';
import { encodeBrandCursor, decodeBrandCursor } from './brand-cursor';
import { SearchBrandsRequest } from './dto/search-brands.request';
import { Query, Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiOperation,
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
  @ApiOperation({
    summary: '브랜드 검색',
    description:
      '로그인 없이 이름 일부를 대소문자 구분 없이 검색합니다. 첫 요청은 cursor를 생략합니다. 같은 검색어로 nextCursor를 전달하고 값이 null이면 종료하세요. 검색어를 바꾸면 처음부터 조회합니다.',
  })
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
