import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import { ApiHttpException } from '../../app/http/error-response';
import {
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StorageUnavailable } from '../../storage/application';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import {
  IssueProfilePhotoUploadCommand,
  IssueProfilePhotoUploadUrlUseCase,
  InvalidUpload,
} from '../application';
import {
  IssueUploadRequest,
  IssueUploadApiResponse,
} from './dto/issue-upload.dto';
@ApiTags('storage')
@ApiCookieAuth('session')
@UseGuards(SessionGuard)
@Controller('storage')
export class ProfilePhotoUploadController {
  constructor(private readonly issue: IssueProfilePhotoUploadUrlUseCase) {}
  @Post('upload-urls')
  @ProtectMutation()
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: IssueUploadApiResponse })
  @ApiUnauthorizedResponse({ description: '사용자 인증 필요' })
  @ApiBadRequestResponse({ description: '잘못된 업로드 형식 또는 크기' })
  @ApiServiceUnavailableResponse({
    description: '스토리지 또는 DB 연결 오류',
  })
  @ApiOperation({
    summary: '프로필 사진 업로드 URL 발급',
    description:
      '사진마다 발급받은 uploadUrl에 동일한 Content-Type으로 파일을 직접 PUT합니다. 최대 10 MiB입니다. 성공 후 objectKey를 PUT /api/users/me/profile의 profileImageObjectKeys에 포함하세요.',
  })
  async issueStorageUploadUrl(
    @Req() req: UserRequest,
    @Body() body: IssueUploadRequest,
  ): Promise<IssueUploadApiResponse> {
    try {
      return {
        data: await this.issue.execute(
          new IssueProfilePhotoUploadCommand(
            req.userId,
            body.contentType,
            body.contentLength,
          ),
        ),
      };
    } catch (e) {
      if (e instanceof InvalidUpload)
        throw new ApiHttpException(400, 'PROFILE_UPLOAD_INVALID', e.message);
      if (e instanceof StorageUnavailable)
        throw new ApiHttpException(
          503,
          'STORAGE_UNAVAILABLE',
          '업로드 URL을 발급할 수 없습니다.',
        );
      throw e;
    }
  }
}
