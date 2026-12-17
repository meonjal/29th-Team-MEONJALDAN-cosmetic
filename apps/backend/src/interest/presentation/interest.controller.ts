import { OffsetPageQuery } from '../../app/http/pagination.dto';
import { Query, Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiOperation,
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
  @ApiOperation({
    summary: '관심사 목록 조회',
    description:
      '로그인 없이 프로필 관심사와 게시글 주제 선택지를 표시 순서와 ID 순으로 조회합니다. 선택한 id를 프로필 저장 시 interestIds로, 게시글 작성 시 topicIds로 보내세요. offset은 건너뛸 항목 수입니다.',
  })
  async listInterests(
    @Query() page: OffsetPageQuery,
  ): Promise<InterestPageResponse> {
    const { offset, limit } = page;
    const { items, total } = await this.interests.list(offset, limit);
    return { data: items, pagination: { offset, limit, total } };
  }
}
