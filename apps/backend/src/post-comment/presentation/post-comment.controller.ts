import { StorageUnavailable } from '../../storage/application';
import { encodeCommentCursor, decodeCommentCursor } from './comment-cursor';
import {
  Get,
  Patch,
  Delete,
  Query,
  Header,
  HttpCode,
  Body,
  Controller,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiNoContentResponse,
  ApiConflictResponse,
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
  ListPostCommentsUseCase,
  UpdatePostCommentUseCase,
  DeletePostCommentUseCase,
  CreatePostCommentCommand,
  CreatePostCommentUseCase,
  PostCommentError,
} from '../application';
import {
  CommentPageRequest,
  PostCommentPage,
  UpdatePostCommentRequest,
  UpdatePostCommentResponse,
  CreatePostCommentRequest,
  CreatePostCommentResponse,
} from './post-comment.dto';

@ApiTags('posts')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: '로그인 필요' })
@ApiServiceUnavailableResponse({ description: 'DB 또는 저장소 이용 불가' })
@ApiBadRequestResponse({ description: '잘못된 식별자 또는 입력값' })
@ApiNotFoundResponse({ description: '게시글 또는 댓글 없음' })
@Controller('posts')
@UseGuards(DatabaseGuard, SessionGuard)
export class PostCommentController {
  constructor(
    private readonly list: ListPostCommentsUseCase,
    private readonly edit: UpdatePostCommentUseCase,
    private readonly remove: DeletePostCommentUseCase,
    private readonly comments: CreatePostCommentUseCase,
  ) {}

  @Get(':postId/comments')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '댓글 목록 조회',
    description:
      '로그인한 회원이 작성 순서대로 댓글을 읽습니다. 다음 페이지는 같은 글의 nextCursor로 조회합니다.',
  })
  @ApiParam({ name: 'postId', format: 'uuid', description: '게시글 ID' })
  @ApiOkResponse({ type: PostCommentPage })
  async listPostComments(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) id: string,
    @Query() page: CommentPageRequest,
  ): Promise<PostCommentPage> {
    const postId = id.toLowerCase();
    const { items, next } = await this.list
      .list({
        postId,
        viewerId: req.userId,
        limit: page.limit,
        after: page.cursor
          ? decodeCommentCursor(postId, page.cursor)
          : undefined,
      })
      .catch(handleError);
    return {
      data: items,
      pagination: {
        nextCursor: next ? encodeCommentCursor(postId, next) : null,
      },
    };
  }
  @Patch(':postId/comments/:commentId')
  @Header('Cache-Control', 'private, no-store')
  @ProtectMutation()
  @ApiOperation({
    summary: '댓글 수정',
    description: '본인 댓글만 수정합니다. 버전 충돌 시 목록을 다시 조회하세요.',
  })
  @ApiParam({ name: 'postId', format: 'uuid', description: '게시글 ID' })
  @ApiParam({ name: 'commentId', format: 'uuid', description: '댓글 ID' })
  @ApiOkResponse({ type: UpdatePostCommentResponse })
  @ApiConflictResponse({ description: '다른 기기에서 수정한 댓글' })
  async updatePostComment(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) postId: string,
    @Param('commentId', uuidParam('commentId')) commentId: string,
    @Body() body: UpdatePostCommentRequest,
  ): Promise<UpdatePostCommentResponse> {
    return {
      data: await this.edit
        .update({
          postId,
          commentId: commentId.toLowerCase(),
          userId: req.userId,
          content: body.content,
          expectedVersion: body.expectedVersion,
        })
        .catch(handleError),
    };
  }
  @Delete(':postId/comments/:commentId')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(204)
  @ProtectMutation()
  @ApiOperation({
    summary: '댓글 삭제',
    description:
      '본인 댓글의 본문과 관련 알림을 삭제합니다. 같은 댓글의 재삭제도 성공합니다.',
  })
  @ApiParam({ name: 'postId', format: 'uuid', description: '게시글 ID' })
  @ApiParam({ name: 'commentId', format: 'uuid', description: '댓글 ID' })
  @ApiNoContentResponse({ description: '삭제 성공. 응답 본문 없음' })
  async deletePostComment(
    @Req() req: UserRequest,
    @Param('postId', uuidParam('postId')) postId: string,
    @Param('commentId', uuidParam('commentId')) commentId: string,
  ): Promise<void> {
    await this.remove
      .delete({ postId, commentId, userId: req.userId })
      .catch(handleError);
  }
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

function handleError(error: unknown): never {
  if (error instanceof StorageUnavailable)
    throw new ApiHttpException(
      503,
      'STORAGE_UNAVAILABLE',
      '미디어 주소를 발급할 수 없습니다.',
    );
  if (error instanceof PostCommentError) {
    const status = {
      POST_NOT_FOUND: 404,
      POST_COMMENT_NOT_FOUND: 404,
      POST_COMMENT_FORBIDDEN: 403,
      POST_COMMENT_VERSION_CONFLICT: 409,
      POST_COMMENT_INVALID_CONTENT: 400,
    };
    throw new ApiHttpException(status[error.code], error.code, error.message);
  }
  throw error;
}
