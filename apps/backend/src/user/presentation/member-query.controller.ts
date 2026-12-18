import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Req,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiBadRequestResponse,
  ApiOperation,
  ApiOkResponse,
} from '@nestjs/swagger';
import { ApiHttpException } from '../../app/http/error-response';
import { uuidParam } from '../../app/http/validation';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import { StorageUnavailable } from '../../storage/application';
import {
  AccountNotFound,
  InvalidPhotoKey,
  ProfileUserNotFound,
  UserUseCase,
  type FollowQuery,
} from '../application';
import {
  FollowPageResponse,
  MyAccountApiResponse,
  PublicProfileApiResponse,
} from './dto/my-profile.response';
import {
  FollowPageQuery,
  decodeFollowCursor,
  encodeFollowCursor,
} from './follow-cursor';

function memberRead() {
  return applyDecorators(
    Header('Cache-Control', 'private, no-store'),
    ApiParam({
      name: 'userId',
      format: 'uuid',
      description: '조회 대상 회원 ID',
    }),
    ApiBadRequestResponse({ description: '회원 ID 또는 조회 조건 오류' }),
    ApiNotFoundResponse({ description: '회원 없음' }),
  );
}
@ApiTags('user')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: '로그인 필요' })
@ApiServiceUnavailableResponse({ description: 'DB 또는 사진 저장소 사용 불가' })
@UseGuards(SessionGuard, DatabaseGuard)
@Controller('users')
export class MemberQueryController {
  constructor(private readonly users: UserUseCase) {}
  @Get('me/account')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '내 연결 계정 조회',
    description: '가입한 소셜 서비스와 일부를 가린 이메일을 확인합니다.',
  })
  @ApiOkResponse({ type: MyAccountApiResponse })
  @ApiNotFoundResponse({ description: '연결 계정 없음' })
  async getMyAccount(@Req() req: UserRequest): Promise<MyAccountApiResponse> {
    try {
      return { data: await this.users.getMyAccount(req.userId) };
    } catch (error) {
      if (error instanceof AccountNotFound)
        throw new ApiHttpException(
          404,
          'ACCOUNT_NOT_FOUND',
          '연결 계정을 찾을 수 없습니다.',
        );
      throw error;
    }
  }
  @Get(':userId/profile')
  @memberRead()
  @ApiOperation({
    summary: '회원 공개 프로필 조회',
    description:
      '게시글·팔로워·팔로잉 수와 로그인 회원의 팔로우 상태를 조회합니다. 본인도 공개 정보만 반환합니다.',
  })
  @ApiOkResponse({ type: PublicProfileApiResponse })
  async getPublicProfile(
    @Req() req: UserRequest,
    @Param('userId', uuidParam('userId')) id: string,
  ): Promise<PublicProfileApiResponse> {
    return this.read(async () => ({
      data: await this.users.getPublicProfile(id, req.userId),
    }));
  }
  @Get(':userId/followers')
  @memberRead()
  @ApiOperation({
    summary: '팔로워 목록 조회',
    description:
      '이 회원을 팔로우한 사람을 최근 관계부터 조회합니다. 다음 페이지는 같은 목록의 nextCursor를 사용합니다.',
  })
  @ApiOkResponse({ type: FollowPageResponse })
  async listFollowers(
    @Req() req: UserRequest,
    @Param('userId', uuidParam('userId')) id: string,
    @Query() page: FollowPageQuery,
  ): Promise<FollowPageResponse> {
    return this.page(req.userId, id, 'followers', page);
  }
  @Get(':userId/followings')
  @memberRead()
  @ApiOperation({
    summary: '팔로잉 목록 조회',
    description:
      '이 회원이 팔로우하는 사람을 최근 관계부터 조회합니다. 팔로우 여부는 로그인 회원 기준입니다.',
  })
  @ApiOkResponse({ type: FollowPageResponse })
  async listFollowings(
    @Req() req: UserRequest,
    @Param('userId', uuidParam('userId')) id: string,
    @Query() page: FollowPageQuery,
  ): Promise<FollowPageResponse> {
    return this.page(req.userId, id, 'followings', page);
  }
  private page(
    viewerId: string,
    id: string,
    direction: FollowQuery['direction'],
    page: FollowPageQuery,
  ) {
    const scope = { targetId: id.toLowerCase(), direction };
    return this.read(async () => {
      const { items, next } = await this.users.listFollows({
        ...scope,
        viewerId,
        limit: page.limit,
        after: page.cursor ? decodeFollowCursor(scope, page.cursor) : undefined,
      });
      return {
        data: items,
        pagination: {
          nextCursor: next ? encodeFollowCursor(scope, next) : null,
        },
      };
    });
  }
  private async read<T>(load: () => Promise<T>) {
    try {
      return await load();
    } catch (error) {
      if (error instanceof ProfileUserNotFound)
        throw new ApiHttpException(
          404,
          'PROFILE_NOT_FOUND',
          '사용자를 찾을 수 없습니다.',
        );
      if (
        error instanceof InvalidPhotoKey ||
        error instanceof StorageUnavailable
      )
        throw new ApiHttpException(
          503,
          'STORAGE_UNAVAILABLE',
          '사진 저장소를 사용할 수 없습니다.',
        );
      throw error;
    }
  }
}
