import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiOperation,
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
  @ApiBadRequestResponse({
    description: '본문, 미디어, 주제 또는 상품 태그 오류',
  })
  @ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
  @ApiUnauthorizedResponse({ description: '로그인 필요' })
  @ApiNotFoundResponse({
    description: '본인 미디어, 주제 또는 활성 상품 옵션 없음',
  })
  @ApiConflictResponse({ description: '미디어 미완료, 만료 또는 이미 사용됨' })
  @ApiOperation({
    summary: '게시글 작성',
    description:
      '**첨부 순서**\n\n1. POST /api/posts/media/upload-urls로 파일별 URL을 발급받습니다.\n2. 서명 URL로 파일을 PUT하고 POST /api/posts/media/{uploadId}/complete로 검증합니다.\n3. 발급 후 24시간 이내에 본인 소유의 READY 사진과 영상 합계 1~5개를 순서대로 첨부합니다. 영상은 10초 이내 1개만 허용합니다. 첫 항목이 대표입니다.\n\n**주제**\n\nGET /api/interests에서 선택한 ID를 topicIds에 중복 없이 1개 이상 보냅니다.\n\n**상품 태그**\n\n등록 옵션과 직접 입력한 상품은 합쳐 최대 20개입니다. 같은 상품의 다른 옵션은 허용하지만 동일 옵션은 중복할 수 없습니다. 작성 당시 명칭을 저장하며 직접 입력한 상품은 마스터에 추가되지 않습니다.\n\n**재시도**\n\n성공하면 미디어가 ATTACHED로 바뀌며 다시 사용할 수 없습니다. 저장 실패 시 첨부와 태그도 함께 롤백합니다. POST_MEDIA_EXPIRED이면 파일을 재업로드하세요.',
  })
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
