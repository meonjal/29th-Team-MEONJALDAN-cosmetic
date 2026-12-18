import {
  Controller,
  Delete,
  HttpCode,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiHttpException } from '../../app/http/error-response';
import { uuidParam } from '../../app/http/validation';
import { DatabaseGuard } from '../../app/persistence.module';
import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import {
  FollowUserCommand,
  UserFollowUseCase,
  SelfFollowNotAllowed,
  FollowTargetNotFound,
  FollowerNotFound,
} from '../application';

@ApiTags('user')
@ApiCookieAuth('session')
@ApiParam({
  name: 'targetUserId',
  description: '팔로우 대상 회원 식별자',
  format: 'uuid',
  example: '22222222-2222-4222-8222-222222222222',
})
@ApiBadRequestResponse({ description: '대상 식별자 오류 또는 자기 자신 지정' })
@ApiUnauthorizedResponse({ description: '사용자 로그인 필요' })
@ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
@UseGuards(DatabaseGuard, SessionGuard)
@Controller('users/:targetUserId/follow')
export class UserFollowController {
  constructor(private readonly follows: UserFollowUseCase) {}

  @Put()
  @HttpCode(204)
  @ProtectMutation()
  @ApiOperation({
    summary: '회원 팔로우',
    description:
      '로그인한 회원이 다른 회원을 즉시 팔로우합니다. 본문은 필요하지 않으며 반복 요청 시 최초 등록 시각을 유지합니다.',
  })
  @ApiNoContentResponse({ description: '팔로우 완료 또는 이미 팔로우 중' })
  @ApiNotFoundResponse({ description: '대상 회원 없음' })
  async followUser(
    @Req() req: UserRequest,
    @Param('targetUserId', uuidParam('targetUserId')) targetUserId: string,
  ) {
    await this.follows
      .follow(new FollowUserCommand(req.userId, targetUserId))
      .catch(handleFollowError);
  }

  @Delete()
  @HttpCode(204)
  @ProtectMutation()
  @ApiOperation({
    summary: '회원 언팔로우',
    description:
      '로그인한 회원이 지정한 상대에게 등록한 팔로우만 해제합니다. 본문은 필요하지 않으며 관계나 대상이 없어도 성공합니다.',
  })
  @ApiNoContentResponse({ description: '해제 완료 또는 기존 관계 없음' })
  async unfollowUser(
    @Req() req: UserRequest,
    @Param('targetUserId', uuidParam('targetUserId')) targetUserId: string,
  ) {
    await this.follows
      .unfollow(new FollowUserCommand(req.userId, targetUserId))
      .catch(handleFollowError);
  }
}

function handleFollowError(error: unknown): never {
  if (error instanceof SelfFollowNotAllowed)
    throw new ApiHttpException(
      400,
      'SELF_FOLLOW_NOT_ALLOWED',
      '자기 자신을 대상으로 지정할 수 없습니다.',
    );
  if (error instanceof FollowTargetNotFound)
    throw new ApiHttpException(
      404,
      'FOLLOW_TARGET_NOT_FOUND',
      '대상 회원을 찾을 수 없습니다.',
    );
  if (error instanceof FollowerNotFound)
    throw new ApiHttpException(
      401,
      'USER_UNAUTHORIZED',
      '사용자 인증이 필요합니다.',
    );
  throw error;
}
