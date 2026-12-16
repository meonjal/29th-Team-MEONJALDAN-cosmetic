import {
  Body,
  Controller,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiTags,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import { DatabaseGuard } from '../../app/persistence.module';
import { ApiHttpException } from '../../app/http/error-response';
import { uuidParam } from '../../app/http/validation';
import { StorageUnavailable } from '../../storage/application';
import {
  MediaUseCase,
  IssueMedia,
  InvalidMedia,
  UploadMissing,
  UploadConflict,
  MediaBusy,
} from '../application';
import {
  IssuePostMediaRequest,
  PostMediaGrantResponse,
  PostMediaReadyResponse,
} from './media.dto';
async function respond<T>(action: () => Promise<T>) {
  try {
    return { data: await action() };
  } catch (e) {
    if (e instanceof InvalidMedia)
      throw new ApiHttpException(400, 'POST_MEDIA_INVALID', e.message);
    if (e instanceof UploadMissing)
      throw new ApiHttpException(
        404,
        'POST_MEDIA_NOT_FOUND',
        '업로드를 찾을 수 없습니다.',
      );
    if (e instanceof UploadConflict)
      throw new ApiHttpException(409, 'POST_MEDIA_CONFLICT', e.message);
    if (e instanceof StorageUnavailable || e instanceof MediaBusy)
      throw new ApiHttpException(
        503,
        'POST_MEDIA_UNAVAILABLE',
        '잠시 후 다시 시도하세요.',
      );
    throw e;
  }
}
@ApiTags('post-media')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: '로그인 필요' })
@ApiServiceUnavailableResponse({
  description: 'DB, 저장소 또는 미디어 처리기 사용 불가',
})
@ApiBadRequestResponse({ description: '파일 형식, 크기 또는 재생 시간 오류' })
@UseGuards(DatabaseGuard, SessionGuard)
@Controller('posts/media')
export class MediaController {
  constructor(private readonly media: MediaUseCase) {}
  @Post('upload-urls')
  @HttpCode(200)
  @ProtectMutation()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PostMediaGrantResponse })
  issuePostMediaUpload(
    @Req() req: UserRequest,
    @Body() body: IssuePostMediaRequest,
  ): Promise<PostMediaGrantResponse> {
    return respond(() =>
      this.media.issue(
        new IssueMedia(req.userId, body.contentType, body.contentLength),
      ),
    );
  }
  @Post(':uploadId/complete')
  @HttpCode(200)
  @ProtectMutation()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PostMediaReadyResponse })
  @ApiNotFoundResponse({ description: '소유한 업로드를 찾을 수 없음' })
  @ApiConflictResponse({ description: '파일 미전송, 만료 또는 사용 완료' })
  completePostMediaUpload(
    @Req() req: UserRequest,
    @Param('uploadId', uuidParam('uploadId')) id: string,
  ): Promise<PostMediaReadyResponse> {
    return respond(() => this.media.complete(req.userId, id));
  }
}
