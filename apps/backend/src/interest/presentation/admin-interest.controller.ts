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
  AdminInterestUseCase,
  CreateInterestCommand,
  UpdateInterestCommand,
  DeleteInterestCommand,
} from '../application';
import { InterestErrorFilter } from './interest-error.filter';
import { CreateInterestRequest } from './dto/create-interest.request';
import { UpdateInterestRequest } from './dto/update-interest.request';
import { InterestApiResponse } from './dto/interest.response';

@ApiTags('admin-interests')
@ApiSecurity('adminSession')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiBadRequestResponse({ description: '입력 오류' })
@ApiServiceUnavailableResponse({ description: 'DB 미설정' })
@UseGuards(DatabaseGuard)
@UseFilters(InterestErrorFilter)
@AdminEndpoint('interests')
export class AdminInterestController {
  constructor(private readonly interests: AdminInterestUseCase) {}

  @Post()
  @ApiCreatedResponse({ type: InterestApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
  @ApiOperation({
    summary: '관심사 등록',
    description:
      '회원이 프로필에서 선택할 관심사를 추가합니다. 이름 앞뒤 공백을 제거한 후 중복되면 409를 반환합니다.',
  })
  async createAdminInterest(
    @Body() body: CreateInterestRequest,
  ): Promise<InterestApiResponse> {
    return {
      data: await this.interests.create(
        new CreateInterestCommand(body.name, body.sortOrder),
      ),
    };
  }

  @Patch(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: InterestApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
  @ApiNotFoundResponse({ description: '관심사 없음' })
  @ApiOperation({
    summary: '관심사 수정',
    description:
      '이름 또는 표시 순서를 변경합니다. 변경할 필드만 보내세요. 회원의 기존 선택은 같은 ID를 유지합니다.',
  })
  async updateAdminInterest(
    @Param('id', uuidParam('id')) id: string,
    @Body() body: UpdateInterestRequest,
  ): Promise<InterestApiResponse> {
    return {
      data: await this.interests.update(
        new UpdateInterestCommand(id, body.name, body.sortOrder),
      ),
    };
  }

  @Delete(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제 완료' })
  @ApiConflictResponse({
    description: '프로필이나 게시글에서 사용 중인 관심사',
  })
  @ApiNotFoundResponse({ description: '관심사 없음' })
  @ApiOperation({
    summary: '관심사 삭제',
    description:
      '프로필이나 게시글에서 사용 중인 관심사는 삭제할 수 없습니다. 409이면 연결된 선택 내역을 확인하세요. 성공 시 목록에서 제거하세요.',
  })
  deleteAdminInterest(@Param('id', uuidParam('id')) id: string): Promise<void> {
    return this.interests.remove(new DeleteInterestCommand(id));
  }
}
