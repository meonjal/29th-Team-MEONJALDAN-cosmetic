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
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { StorageUnavailable } from '../../storage/application';
import {
  UserTokenGuard,
  type UserRequest,
} from '../../auth/web/user-token.guard';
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
@ApiBearerAuth()
@UseGuards(UserTokenGuard)
@Controller('storage')
export class ProfilePhotoUploadController {
  constructor(private readonly issue: IssueProfilePhotoUploadUrlUseCase) {}
  @Post('upload-urls')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: IssueUploadApiResponse })
  @ApiUnauthorizedResponse({ description: '사용자 인증 필요' })
  @ApiBadRequestResponse({ description: '잘못된 업로드 형식 또는 크기' })
  @ApiServiceUnavailableResponse({
    description: '스토리지 서명 또는 인증 설정 오류',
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
