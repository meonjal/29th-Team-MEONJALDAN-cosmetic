import { OffsetPageQuery } from '../../app/http/pagination.dto';
import { Query, Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import { InterestUseCase } from '../application';
import { InterestPageResponse } from './dto/interest-page.response';

@ApiTags('interests')
@Controller('interests')
@UseGuards(DatabaseGuard)
export class InterestController {
  constructor(private readonly interests: InterestUseCase) {}
  @Get()
  @ApiOkResponse({ type: InterestPageResponse })
  @ApiServiceUnavailableResponse({ description: 'DB 미설정' })
  @ApiBadRequestResponse({ description: '페이지 입력 오류' })
  async listInterests(
    @Query() page: OffsetPageQuery,
  ): Promise<InterestPageResponse> {
    const { offset, limit } = page;
    const { items, total } = await this.interests.list(offset, limit);
    return { data: items, pagination: { offset, limit, total } };
  }
}
