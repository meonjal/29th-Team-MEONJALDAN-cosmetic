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
@ApiSecurity('adminApiKey')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiBadRequestResponse({ description: '입력 오류' })
@ApiServiceUnavailableResponse({ description: '관리자 키 또는 DB 미설정' })
@UseGuards(AdminApiKeyGuard, DatabaseGuard)
@UseFilters(InterestErrorFilter)
@Controller('admin/interests')
export class AdminInterestController {
  constructor(private readonly interests: AdminInterestUseCase) {}

  @Post()
  @ApiCreatedResponse({ type: InterestApiResponse })
  @ApiConflictResponse({ description: '중복 이름' })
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
  @ApiConflictResponse({ description: '사용자가 선택 중인 관심사' })
  @ApiNotFoundResponse({ description: '관심사 없음' })
  deleteAdminInterest(@Param('id', uuidParam('id')) id: string): Promise<void> {
    return this.interests.remove(new DeleteInterestCommand(id));
  }
}
