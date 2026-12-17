import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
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
  CreatePostCommentCommand,
  CreatePostCommentUseCase,
  PostCommentError,
} from '../application';
import {
  CreatePostCommentRequest,
  CreatePostCommentResponse,
} from './post-comment.dto';

@ApiTags('posts')
@ApiCookieAuth('session')
@Controller('posts')
@UseGuards(DatabaseGuard, SessionGuard)
export class PostCommentController {
  constructor(private readonly comments: CreatePostCommentUseCase) {}

  @Post(':postId/comments')
  @ProtectMutation()
  @ApiOperation({
    summary: '게시글 댓글 작성',
    description:
      '로그인한 회원이 본인 또는 다른 회원의 게시글에 텍스트 댓글을 남깁니다. content만 전달하세요. 같은 내용을 다시 요청해도 새 댓글이 생성됩니다.',
  })
  @ApiParam({
    name: 'postId',
    description: '댓글을 작성할 게시글 식별자',
    format: 'uuid',
    example: '28c229c8-87dd-4af3-a5a5-2e482a58a0db',
  })
  @ApiCreatedResponse({ type: CreatePostCommentResponse })
  @ApiBadRequestResponse({
    description: '잘못된 게시글 식별자, 댓글 본문 또는 허용되지 않는 필드',
  })
  @ApiUnauthorizedResponse({ description: '로그인 필요' })
  @ApiNotFoundResponse({ description: '게시글 없음' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  async createPostComment(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) postId: string,
    @Body() body: CreatePostCommentRequest,
  ): Promise<CreatePostCommentResponse> {
    try {
      return {
        data: await this.comments.create(
          new CreatePostCommentCommand(postId, req.userId, body.content),
        ),
      };
    } catch (error) {
      if (!(error instanceof PostCommentError)) throw error;
      throw new ApiHttpException(
        error.code === 'POST_NOT_FOUND' ? 404 : 400,
        error.code,
        error.message,
      );
    }
  }
}
