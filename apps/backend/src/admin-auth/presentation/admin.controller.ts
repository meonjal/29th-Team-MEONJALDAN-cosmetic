import { AdminEndpoint } from '../../app/http/admin-endpoint';
import {
  Body,
  Catch,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { ServerResponse } from 'node:http';
import { AdminError, AdminUseCase } from '../../admin/application';
import { AdminAuthUseCase } from '../application';
import { DatabaseGuard } from '../../app/persistence.module';
import { uuidParam } from '../../app/http/validation';
import { replyError } from '../../app/http/error-response';
import { OffsetPageQuery } from '../../app/http/pagination.dto';
import {
  type AdminRequest,
  clientInfo,
  cookie,
  DuringSetup,
  CheckPassword,
  LoginOnly,
} from './admin.guard';
import {
  AdminCreatedResponse,
  AdminListResponse,
  AdminLoginRequest,
  AdminPasswordRequest,
  AdminNameRequest,
  AdminResponse,
  AdminResetResponse,
  AdminHistoryResponse,
  CreateAdminRequest,
} from './admin.dto';

@Catch(AdminError)
class AdminFilter implements ExceptionFilter {
  catch({ code, message }: AdminError, host: ArgumentsHost) {
    const status: Record<string, number> = {
      ADMIN_LOGIN_FAILED: 401,
      ADMIN_UNAUTHORIZED: 401,
      ADMIN_SELF_FORBIDDEN: 403,
      ADMIN_DUPLICATE: 409,
      ADMIN_STATE_CONFLICT: 409,
      ADMIN_NOT_FOUND: 404,
    };
    replyError(host, status[code] ?? 400, { code, message });
  }
}
const headers = { 'Set-Cookie': { schema: { type: 'string' } } };
const target = () => Param('id', uuidParam('id'));
@ApiTags('admin-auth')
@UseFilters(AdminFilter)
@UseGuards(DatabaseGuard)
@AdminEndpoint('auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthUseCase,
    private readonly admins: AdminUseCase,
  ) {}
  @LoginOnly()
  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse, headers })
  @ApiOperation({
    summary: '관리자 로그인',
    description:
      '인증에 성공하면 HttpOnly 관리자 세션 쿠키를 발급합니다. mustChangePassword가 true이면 비밀번호 변경 화면으로 이동하세요. 연속 5회 실패하면 수동 해제 전까지 잠깁니다. 401 응답은 실패 사유를 구분하지 않으며 429이면 요청을 멈추고 잠시 후 재시도하세요.',
  })
  async loginAdmin(
    @Body() body: AdminLoginRequest,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ): Promise<AdminResponse> {
    const { token, admin } = await this.auth.login(
      body.loginId,
      body.password,
      clientInfo(req),
    );
    res.setHeader('Set-Cookie', cookie(token));
    return { data: admin };
  }
  @DuringSetup()
  @ApiCookieAuth('adminSession')
  @Get('me')
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '현재 관리자 확인',
    description:
      '관리자 화면 진입 시 세션과 계정 상태를 확인합니다. 임시 비밀번호 사용 중에도 호출할 수 있습니다. 401이면 관리자 로그인 화면으로 이동하세요.',
  })
  async getCurrentAdmin(@Req() req: AdminRequest): Promise<AdminResponse> {
    return { data: await this.admins.detail(req.admin.id) };
  }
  @DuringSetup()
  @ApiCookieAuth('adminSession')
  @CheckPassword()
  @Patch('password')
  @HttpCode(204)
  @ApiNoContentResponse({ headers })
  @ApiOperation({
    summary: '내 관리자 비밀번호 변경',
    description:
      '현재 비밀번호를 확인한 뒤 기존과 다른 10~128자의 새 비밀번호로 변경합니다. 아이디, 흔한 비밀번호, 반복 문자열은 피하세요. 성공하면 모든 관리자 세션이 폐기되므로 새 비밀번호로 다시 로그인하세요.',
  })
  async changeAdminPassword(
    @Req() req: AdminRequest,
    @Body() body: AdminPasswordRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    await this.auth.change(req.admin, body.currentPassword, body.newPassword);
    res.setHeader('Set-Cookie', cookie(''));
  }
  @DuringSetup()
  @ApiCookieAuth('adminSession')
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ headers })
  @ApiOperation({
    summary: '현재 관리자 세션 종료',
    description:
      '이 브라우저의 관리자 세션만 폐기하고 쿠키를 만료시킵니다. 임시 비밀번호 상태에서도 호출할 수 있습니다.',
  })
  async logoutAdmin(
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    await this.auth.logout(req.admin, false);
    res.setHeader('Set-Cookie', cookie(''));
  }
  @DuringSetup()
  @ApiCookieAuth('adminSession')
  @Post('logout-all')
  @HttpCode(204)
  @ApiNoContentResponse({ headers })
  @ApiOperation({
    summary: '내 관리자 세션 전체 종료',
    description:
      '현재 계정으로 로그인한 모든 기기의 관리자 세션을 폐기합니다. 현재 브라우저의 쿠키도 만료됩니다.',
  })
  async logoutAllAdminSessions(
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    await this.auth.logout(req.admin, true);
    res.setHeader('Set-Cookie', cookie(''));
  }
}
@ApiTags('admins')
@ApiCookieAuth('adminSession')
@UseFilters(AdminFilter)
@UseGuards(DatabaseGuard)
@AdminEndpoint('admins')
export class AdminController {
  constructor(
    private readonly auth: AdminAuthUseCase,
    private readonly admins: AdminUseCase,
  ) {}
  @Post()
  @ApiCreatedResponse({ type: AdminCreatedResponse })
  @ApiOperation({
    summary: '관리자 계정 생성',
    description:
      '고유한 로그인 아이디와 표시 이름으로 계정을 만듭니다. 응답의 임시 비밀번호는 다시 조회할 수 없습니다. 안전하게 전달하고 로그에 기록하지 마세요.',
  })
  async createAdmin(
    @Req() req: AdminRequest,
    @Body() body: CreateAdminRequest,
  ): Promise<AdminCreatedResponse> {
    return { data: await this.auth.create(req.admin, body.loginId, body.name) };
  }
  @Get()
  @ApiOkResponse({ type: AdminListResponse })
  @ApiOperation({
    summary: '관리자 목록 조회',
    description:
      '전체 관리자 계정을 로그인 아이디 순으로 반환합니다. 상태와 실패 횟수를 확인하고 계정 관리 작업에는 id를 사용하세요.',
  })
  async listAdmins(): Promise<AdminListResponse> {
    return { data: await this.admins.list() };
  }
  @Get(':id')
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '관리자 상세 조회',
    description:
      '관리자 UUID로 상태와 비밀번호 변경 필요 여부를 확인합니다. 로그인 시도와 계정 변경 내역은 login-histories에서 별도로 조회하세요.',
  })
  async getAdmin(@target() id: string): Promise<AdminResponse> {
    return { data: await this.admins.detail(id) };
  }
  @Patch(':id')
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '관리자 표시 이름 변경',
    description:
      '대상 계정의 이름만 변경합니다. 본인도 변경할 수 있으며 로그인 아이디와 기존 세션은 유지됩니다.',
  })
  async renameAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
    @Body() body: AdminNameRequest,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'rename', body.name) };
  }
  @Post(':id/unlock')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '다른 관리자 로그인 잠금 해제',
    description:
      'LOCKED 계정을 ACTIVE로 바꾸고 연속 실패 횟수를 0으로 초기화합니다. DISABLED 계정은 enable을 사용하세요. 409이면 최신 상태를 다시 조회하세요.',
  })
  async unlockAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'unlock') };
  }
  @Post(':id/disable')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '다른 관리자 계정 사용 중지',
    description:
      '대상 계정을 DISABLED로 변경하고 기존 세션을 모두 폐기합니다. 이미 중지된 계정에는 409를 반환합니다.',
  })
  async disableAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'disable') };
  }
  @Post(':id/enable')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse })
  @ApiOperation({
    summary: '다른 관리자 계정 사용 재개',
    description:
      'DISABLED 계정만 ACTIVE로 변경합니다. 이전 세션은 복구되지 않으므로 다시 로그인해야 합니다. 로그인 실패 잠금에는 unlock을 사용하세요.',
  })
  async enableAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'enable') };
  }
  @Post(':id/reset-password')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResetResponse })
  @ApiOperation({
    summary: '다른 관리자 임시 비밀번호 발급',
    description:
      '기존 세션을 모두 폐기하고 응답에서만 임시 비밀번호를 제공합니다. 로그인 잠금과 사용 중지는 유지되며 필요한 경우 별도로 해제하세요.',
  })
  async resetAdminPassword(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResetResponse> {
    return { data: await this.auth.reset(req.admin, id) };
  }
  @Get(':id/login-histories')
  @ApiOkResponse({ type: AdminHistoryResponse })
  @ApiOperation({
    summary: '관리자 로그인 및 계정 작업 이력 조회',
    description:
      '대상 계정의 로그인 시도와 계정 변경 기록을 최신순으로 반환합니다. 다음 페이지는 offset에 limit을 더해 요청하세요.',
  })
  getAdminHistory(
    @target() id: string,
    @Query() query: OffsetPageQuery,
  ): Promise<AdminHistoryResponse> {
    return this.auth.history(id, query.limit, query.offset);
  }
}
