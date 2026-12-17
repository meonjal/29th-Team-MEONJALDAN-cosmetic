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
import { LikePostCommand, LikePostUseCase, PostError } from '../application';

@ApiTags('posts')
@ApiCookieAuth('session')
@Controller('posts')
@UseGuards(DatabaseGuard, SessionGuard)
export class PostLikeController {
  constructor(private readonly likes: LikePostUseCase) {}

  @Put(':postId/like')
  @HttpCode(204)
  @ProtectMutation()
  @ApiOperation({
    summary: '게시글 좋아요 등록',
    description:
      '로그인한 회원이 본인 또는 다른 회원의 게시글에 좋아요를 등록합니다. 요청 본문은 필요하지 않습니다. 이미 등록한 경우 최초 등록 시각을 유지하며 다시 요청해도 취소되지 않습니다.',
  })
  @ApiParam({
    name: 'postId',
    description: '좋아요를 등록할 게시글 식별자',
    format: 'uuid',
    example: '28c229c8-87dd-4af3-a5a5-2e482a58a0db',
  })
  @ApiNoContentResponse({
    description: '최초 등록 및 중복 요청 성공. 응답 본문 없음',
  })
  @ApiBadRequestResponse({ description: '잘못된 게시글 식별자' })
  @ApiUnauthorizedResponse({ description: '로그인 필요' })
  @ApiNotFoundResponse({ description: '게시글 없음' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  async likePost(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) postId: string,
  ): Promise<void> {
    try {
      await this.likes.like(new LikePostCommand(postId, req.userId));
    } catch (error) {
      if (error instanceof PostError && error.code === 'POST_NOT_FOUND')
        throw new ApiHttpException(404, error.code, error.message);
      throw error;
    }
  }

  @Delete(':postId/like')
  @HttpCode(204)
  @ProtectMutation()
  @ApiOperation({
    summary: '게시글 좋아요 취소',
    description:
      '로그인한 회원의 좋아요만 삭제합니다. 요청 본문은 필요하지 않습니다. 게시글이나 좋아요가 없어도 성공하며, 다시 등록하면 새 등록 시각이 기록됩니다.',
  })
  @ApiParam({
    name: 'postId',
    description: '좋아요를 취소할 게시글 식별자',
    format: 'uuid',
    example: '28c229c8-87dd-4af3-a5a5-2e482a58a0db',
  })
  @ApiNoContentResponse({ description: '좋아요 취소 완료. 응답 본문 없음' })
  @ApiBadRequestResponse({ description: '잘못된 게시글 식별자' })
  @ApiUnauthorizedResponse({ description: '로그인 필요' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  async unlikePost(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) postId: string,
  ): Promise<void> {
    await this.likes.unlike(new LikePostCommand(postId, req.userId));
  }
}
