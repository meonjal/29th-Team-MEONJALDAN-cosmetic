import {
  Body,
  Catch,
  Controller,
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
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthUseCase,
    private readonly admins: AdminUseCase,
  ) {}
  @LoginOnly()
  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse, headers })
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
  async getCurrentAdmin(@Req() req: AdminRequest): Promise<AdminResponse> {
    return { data: await this.admins.detail(req.admin.id) };
  }
  @DuringSetup()
  @ApiCookieAuth('adminSession')
  @CheckPassword()
  @Patch('password')
  @HttpCode(204)
  @ApiNoContentResponse({ headers })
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
@Controller('admin/admins')
export class AdminController {
  constructor(
    private readonly auth: AdminAuthUseCase,
    private readonly admins: AdminUseCase,
  ) {}
  @Post()
  @ApiCreatedResponse({ type: AdminCreatedResponse })
  async createAdmin(
    @Req() req: AdminRequest,
    @Body() body: CreateAdminRequest,
  ): Promise<AdminCreatedResponse> {
    return { data: await this.auth.create(req.admin, body.loginId, body.name) };
  }
  @Get()
  @ApiOkResponse({ type: AdminListResponse })
  async listAdmins(): Promise<AdminListResponse> {
    return { data: await this.admins.list() };
  }
  @Get(':id')
  @ApiOkResponse({ type: AdminResponse })
  async getAdmin(@target() id: string): Promise<AdminResponse> {
    return { data: await this.admins.detail(id) };
  }
  @Patch(':id')
  @ApiOkResponse({ type: AdminResponse })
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
  async unlockAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'unlock') };
  }
  @Post(':id/disable')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse })
  async disableAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'disable') };
  }
  @Post(':id/enable')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResponse })
  async enableAdmin(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResponse> {
    return { data: await this.auth.update(req.admin, id, 'enable') };
  }
  @Post(':id/reset-password')
  @HttpCode(200)
  @ApiOkResponse({ type: AdminResetResponse })
  async resetAdminPassword(
    @Req() req: AdminRequest,
    @target() id: string,
  ): Promise<AdminResetResponse> {
    return { data: await this.auth.reset(req.admin, id) };
  }
  @Get(':id/login-histories')
  @ApiOkResponse({ type: AdminHistoryResponse })
  getAdminHistory(
    @target() id: string,
    @Query() query: OffsetPageQuery,
  ): Promise<AdminHistoryResponse> {
    return this.auth.history(id, query.limit, query.offset);
  }
}
