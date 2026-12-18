import { ProtectMutation } from '../../auth/presentation/csrf.guard';
import { ApiHttpException } from '../../app/http/error-response';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { InvalidPhotoKey } from '../application';
import { StorageUnavailable } from '../../storage/application';
import { DatabaseGuard } from '../../app/persistence.module';
import { MyInterestsApiResponse } from '../../interest/presentation/dto/interest.response';
import {
  InvalidProfile,
  ProfileNicknameTaken,
  ProfileUserNotFound,
  ReplaceProfileCommand,
  UserUseCase,
} from '../application';
import { ReplaceProfileRequest } from './dto/replace-profile.request';
import { MyProfileApiResponse } from './dto/my-profile.response';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';

@ApiTags('user')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: '세션 쿠키 누락 또는 만료' })
@ApiServiceUnavailableResponse({ description: 'DB 연결 필요' })
@UseGuards(SessionGuard, DatabaseGuard)
@Controller('users/me')
export class UserProfileController {
  constructor(private readonly users: UserUseCase) {}

  @Get('profile')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: MyProfileApiResponse })
  @ApiBadRequestResponse({ description: '사용할 수 없는 프로필 사진 키' })
  @ApiNotFoundResponse({ description: '사용자 없음' })
  @ApiOperation({
    summary: '내 프로필 조회',
    description:
      '현재 회원의 ID, 게시글·팔로워·팔로잉 수, 사진, 관심사, 선호 브랜드를 조회합니다. 표시는 profileImageUrls를 사용하고 비공개 사진을 다시 저장할 때는 profileImageObjectKeys를 사용하세요. 서명 URL이 만료되면 다시 조회합니다.',
  })
  async getMyProfile(@Req() req: UserRequest): Promise<MyProfileApiResponse> {
    try {
      return { data: await this.users.getMyProfile(req.userId) };
    } catch (error) {
      if (error instanceof StorageUnavailable)
        throw new ApiHttpException(
          503,
          'STORAGE_UNAVAILABLE',
          '사진 저장소를 사용할 수 없습니다.',
        );
      if (error instanceof InvalidPhotoKey)
        throw new ApiHttpException(
          400,
          'PROFILE_PHOTO_KEY_INVALID',
          '사용할 수 없는 사진 키입니다.',
          { profileImageObjectKeys: ['사용할 수 없는 사진 키입니다.'] },
        );
      if (error instanceof ProfileUserNotFound)
        throw new ApiHttpException(
          404,
          'PROFILE_NOT_FOUND',
          '사용자를 찾을 수 없습니다.',
        );
      throw error;
    }
  }

  @Put('profile')
  @ProtectMutation()
  @HttpCode(204)
  @ApiNoContentResponse({
    description: '별명, 프로필 사진, 관심사와 선호 브랜드를 함께 저장',
  })
  @ApiBadRequestResponse({
    description: '입력 오류 또는 유효하지 않은 관심사 또는 브랜드',
  })
  @ApiNotFoundResponse({ description: '사용자 없음' })
  @ApiConflictResponse({ description: '이미 사용 중인 별명' })
  @ApiOperation({
    summary: '내 프로필 교체',
    description:
      '별명과 관심사 전체를 보내고 세 사진 필드 중 정확히 하나를 포함하세요. 사진 목록에 빈 배열을 보내면 전체 해제됩니다. 선호 브랜드는 생략하면 유지되고 빈 배열이면 해제됩니다. 409이면 별명을 변경하세요.',
  })
  async replaceMyProfile(
    @Req() req: UserRequest,
    @Body() body: ReplaceProfileRequest,
  ): Promise<void> {
    try {
      await this.users.replaceProfile(
        new ReplaceProfileCommand(
          req.userId,
          body.nickname,
          body.profileImageUrl,
          body.interestIds,
          body.preferredBrandIds,
          body.profileImageUrls,
          body.profileImageObjectKeys,
        ),
      );
    } catch (error) {
      if (error instanceof ProfileNicknameTaken) {
        const message = '이미 사용 중인 별명입니다.';
        throw new ApiHttpException(409, 'PROFILE_NICKNAME_TAKEN', message, {
          nickname: [message],
        });
      }
      if (error instanceof InvalidProfile)
        throw new ApiHttpException(
          400,
          'PROFILE_INVALID',
          error.message,
          error.field ? { [error.field]: [error.message] } : undefined,
        );
      if (error instanceof StorageUnavailable)
        throw new ApiHttpException(
          503,
          'STORAGE_UNAVAILABLE',
          '사진 저장소를 사용할 수 없습니다.',
        );
      if (error instanceof InvalidPhotoKey)
        throw new ApiHttpException(
          400,
          'PROFILE_PHOTO_KEY_INVALID',
          '사용할 수 없는 사진 키입니다.',
          { profileImageObjectKeys: ['사용할 수 없는 사진 키입니다.'] },
        );
      if (error instanceof ProfileUserNotFound)
        throw new ApiHttpException(
          404,
          'PROFILE_NOT_FOUND',
          '사용자를 찾을 수 없습니다.',
        );
      throw error;
    }
  }

  @Get('interests')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: MyInterestsApiResponse })
  @ApiOperation({
    summary: '내가 선택한 관심사 조회',
    description:
      '현재 회원의 선택 항목만 배열로 반환합니다. 편집 화면에서는 GET /api/interests의 전체 목록과 id로 대조하세요.',
  })
  async listMyInterests(
    @Req() req: UserRequest,
  ): Promise<MyInterestsApiResponse> {
    return { data: await this.users.listMyInterests(req.userId) };
  }
}
