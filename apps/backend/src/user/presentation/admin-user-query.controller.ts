import { Get, Header, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminEndpoint } from '../../app/http/admin-endpoint';
import { ApiHttpException } from '../../app/http/error-response';
import { uuidParam } from '../../app/http/validation';
import { DatabaseGuard } from '../../app/persistence.module';
import { AdminUserQueryUseCase } from '../application';
import {
  AdminUserPage,
  AdminUserDetailResponse,
  AdminUserSearchRequest,
} from './admin-user-query.dto';
import {
  adminUserScope,
  encodeAdminUserCursor,
  decodeAdminUserCursor,
} from './admin-user-cursor';

@ApiTags('admin-users')
@ApiSecurity('adminSession')
@ApiUnauthorizedResponse({ description: '관리자 인증 실패' })
@ApiServiceUnavailableResponse({ description: 'DB 연결 불가' })
@UseGuards(DatabaseGuard)
@AdminEndpoint('users')
export class AdminUserQueryController {
  constructor(private readonly users: AdminUserQueryUseCase) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '관리자 회원 목록 및 검색',
    description:
      '조건을 모두 만족하는 회원을 가입 최신순으로 조회합니다. 시각이 없는 회원은 마지막에 표시하며 가입 기간 지정 시 제외합니다.',
  })
  @ApiOkResponse({ type: AdminUserPage })
  @ApiBadRequestResponse({ description: '검색 조건 또는 커서 오류' })
  async listAdminUsers(
    @Query() page: AdminUserSearchRequest,
  ): Promise<AdminUserPage> {
    const { provider, joinedFrom, joinedTo, limit, cursor } = page;
    if (joinedFrom && joinedTo && joinedFrom > joinedTo)
      throw new ApiHttpException(
        400,
        'VALIDATION_FAILED',
        '가입 시작일은 종료일보다 늦을 수 없습니다.',
      );
    const filters = {
      query: page.query.replace(/[A-Z]/g, (c) => c.toLowerCase()),
      userId: page.userId?.toLowerCase(),
      provider,
      joinedFrom,
      joinedTo,
    };
    const scope = adminUserScope(filters);
    const { items, next } = await this.users.list({
      ...filters,
      limit,
      after: cursor ? decodeAdminUserCursor(scope, cursor) : undefined,
    });
    return {
      data: items,
      pagination: {
        nextCursor: next ? encodeAdminUserCursor(scope, next) : null,
      },
    };
  }
  @Get(':userId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '관리자 회원 상세 조회',
    description:
      '회원의 연결 계정과 프로필, 삭제된 글과 댓글을 제외한 활동 수를 조회합니다.',
  })
  @ApiParam({ name: 'userId', format: 'uuid', description: '조회할 회원 ID' })
  @ApiOkResponse({ type: AdminUserDetailResponse })
  @ApiNotFoundResponse({ description: '회원 없음' })
  @ApiBadRequestResponse({ description: '회원 ID 오류' })
  async getAdminUser(
    @Param('userId', uuidParam('userId')) id: string,
  ): Promise<AdminUserDetailResponse> {
    const data = await this.users.detail(id);
    if (!data)
      throw new ApiHttpException(
        404,
        'USER_NOT_FOUND',
        '회원을 찾을 수 없습니다.',
      );
    return { data };
  }
}
