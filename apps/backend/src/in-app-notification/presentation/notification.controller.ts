import {
  Controller,
  Get,
  Patch,
  Put,
  Body,
  Req,
  Query,
  Param,
  UseGuards,
  HttpCode,
  Header,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiTags,
  ApiCookieAuth,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiParam,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import { uuidParam } from '../../app/http/validation';
import { ApiHttpException } from '../../app/http/error-response';
import { CursorPageQuery } from '../../app/http/pagination.dto';
import { cursorPage } from '../../app/http/success-response';
import {
  NotificationInboxUseCase,
  InvalidSettings,
  SettingsConflict,
  NotificationNotFound,
} from '../application';
import { decodePosition, encodePosition } from './notification-cursor';
import {
  NotificationSettingsResponse,
  UpdateNotificationSettingsRequest,
  NotificationPageResponse,
  UnreadNotificationCountResponse,
} from './notification.dto';

@ApiTags('in-app-notifications')
@ApiCookieAuth('session')
@UseGuards(DatabaseGuard, SessionGuard)
@ApiUnauthorizedResponse({ description: '회원 로그인 필요' })
@ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
@Controller('users/me')
export class NotificationController {
  constructor(private readonly inbox: NotificationInboxUseCase) {}
  @Get('notification-settings')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '내 인앱 알림 설정 조회',
    description:
      '로그인한 회원의 전체 및 유형별 선택과 변경에 필요한 버전을 조회합니다.',
  })
  @ApiOkResponse({ type: NotificationSettingsResponse })
  async getNotificationSettings(
    @Req() req: UserRequest,
  ): Promise<NotificationSettingsResponse> {
    return { data: await this.inbox.settings(req.userId) };
  }
  @Patch('notification-settings')
  @ProtectMutation()
  @ApiOperation({
    summary: '인앱 알림 수신 설정 변경',
    description:
      '조회한 버전과 변경할 항목을 하나 이상 보냅니다. 전체 수신을 꺼도 개별 선택과 기존 알림은 유지합니다.',
  })
  @ApiOkResponse({ type: NotificationSettingsResponse })
  @ApiBadRequestResponse({ description: '잘못된 설정 또는 변경 항목 누락' })
  @ApiConflictResponse({ description: '설정 버전 충돌' })
  async updateNotificationSettings(
    @Req() req: UserRequest,
    @Body() patch: UpdateNotificationSettingsRequest,
  ): Promise<NotificationSettingsResponse> {
    try {
      return { data: await this.inbox.update(req.userId, patch) };
    } catch (error) {
      if (error instanceof InvalidSettings)
        throw new ApiHttpException(
          400,
          'NOTIFICATION_SETTINGS_INVALID',
          '변경할 수신 설정을 하나 이상 선택하세요.',
        );
      if (error instanceof SettingsConflict)
        throw new ApiHttpException(
          409,
          'NOTIFICATION_SETTINGS_CONFLICT',
          '최신 수신 설정을 다시 조회하세요.',
        );
      throw error;
    }
  }
  @Get('notifications')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '내 알림함 조회',
    description:
      '최근 30일의 알림을 최신순으로 조회합니다. 처음에는 cursor를 생략하고 다음부터 nextCursor를 전달합니다. 조회만으로 읽음 처리하지 않습니다.',
  })
  @ApiOkResponse({ type: NotificationPageResponse })
  @ApiBadRequestResponse({ description: '잘못된 커서 또는 페이지 크기' })
  async listNotifications(
    @Req() req: UserRequest,
    @Query() query: CursorPageQuery,
  ): Promise<NotificationPageResponse> {
    const rows = await this.inbox.list(
      req.userId,
      query.limit + 1,
      query.cursor ? decodePosition(query.cursor) : undefined,
    );
    return cursorPage(rows, query.limit, encodePosition);
  }
  @Get('notifications/unread-count')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '미읽음 알림 수 조회',
    description:
      '로그인한 회원의 최근 30일 알림 중 읽지 않은 개수를 반환합니다.',
  })
  @ApiOkResponse({ type: UnreadNotificationCountResponse })
  async getUnreadNotificationCount(
    @Req() req: UserRequest,
  ): Promise<UnreadNotificationCountResponse> {
    return { data: { count: await this.inbox.unread(req.userId) } };
  }
  @Put('notifications/:notificationId/read')
  @HttpCode(204)
  @ProtectMutation()
  @ApiParam({
    name: 'notificationId',
    format: 'uuid',
    description: '읽은 알림 식별자',
    example: '22222222-2222-4222-8222-222222222222',
  })
  @ApiOperation({
    summary: '알림 읽음 처리',
    description:
      '본인 알림 한 건을 읽음으로 표시합니다. 본문은 필요하지 않으며 재시도해도 최초 읽은 시각을 유지합니다.',
  })
  @ApiNoContentResponse({ description: '읽음 처리 완료' })
  @ApiBadRequestResponse({ description: '잘못된 알림 식별자' })
  @ApiNotFoundResponse({ description: '본인 알림함에 없는 알림' })
  async markNotificationRead(
    @Req() req: UserRequest,
    @Param('notificationId', uuidParam('notificationId')) id: string,
  ) {
    try {
      await this.inbox.read(req.userId, id);
    } catch (error) {
      if (error instanceof NotificationNotFound)
        throw new ApiHttpException(
          404,
          'NOTIFICATION_NOT_FOUND',
          '알림을 찾을 수 없습니다.',
        );
      throw error;
    }
  }
}
