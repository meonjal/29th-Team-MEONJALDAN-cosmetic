import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiTags,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiServiceUnavailableResponse,
  ApiUnauthorizedResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import { DatabaseGuard } from '../../app/persistence.module';
import { ApiHttpException } from '../../app/http/error-response';
import {
  CreatePostCommand,
  CreatePostUseCase,
  PostError,
} from '../application';
import { CreatePostRequest, CreatePostResponse } from './post.dto';
@ApiTags('posts')
@ApiCookieAuth('session')
@Controller('posts')
@UseGuards(DatabaseGuard, SessionGuard)
export class PostController {
  constructor(private readonly posts: CreatePostUseCase) {}
  @Post()
  @ProtectMutation()
  @ApiCreatedResponse({ type: CreatePostResponse })
  @ApiBadRequestResponse({ description: '본문, 미디어 또는 상품 태그 오류' })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  @ApiUnauthorizedResponse({ description: '로그인 필요' })
  @ApiNotFoundResponse({ description: '본인 미디어 또는 활성 상품 옵션 없음' })
  @ApiConflictResponse({ description: '미디어 미완료, 만료 또는 이미 사용됨' })
  async createPost(
    @Req() req: UserRequest,
    @Body() body: CreatePostRequest,
  ): Promise<CreatePostResponse> {
    try {
      return {
        data: await this.posts.create(new CreatePostCommand(req.userId, body)),
      };
    } catch (error) {
      if (!(error instanceof PostError)) throw error;
      const status = error.code.endsWith('_NOT_FOUND')
        ? 404
        : [
              'POST_MEDIA_NOT_READY',
              'POST_MEDIA_EXPIRED',
              'POST_MEDIA_ALREADY_ATTACHED',
            ].includes(error.code)
          ? 409
          : 400;
      throw new ApiHttpException(status, error.code, error.message);
    }
  }
}
