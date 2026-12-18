import {
  ApiResponse,
  CursorPageResponse,
} from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { InterestResponse } from '../../../interest/presentation/dto/interest.response';
import { BrandResponse } from '../../../brand/presentation/dto/brand.response';

class ProfileFields {
  @ApiProperty({ description: '회원 ID', format: 'uuid', type: String })
  userId!: string;
  @ApiProperty({ description: '작성한 게시글 수', type: Number, minimum: 0 })
  postCount!: number;
  @ApiProperty({
    description: '대상 회원을 팔로우하는 회원 수',
    type: Number,
    minimum: 0,
  })
  followerCount!: number;
  @ApiProperty({
    description: '대상 회원이 팔로우하는 회원 수',
    type: Number,
    minimum: 0,
  })
  followingCount!: number;
  @ApiProperty({
    description: '회원 별명입니다. 아직 설정하지 않았으면 null입니다.',
    type: String,
    nullable: true,
    example: '오늘의립',
  })
  nickname!: string | null;

  @ApiProperty({
    description: '대표 사진 표시용 URL입니다. 사진이 없으면 null입니다.',
    type: String,
    format: 'uri',
    nullable: true,
  })
  profileImageUrl!: string | null;

  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uri' },
    maxItems: 5,
    description: '저장 순서의 프로필 사진. 첫 사진이 대표 이미지입니다.',
  })
  profileImageUrls!: string[];
  @ApiProperty({
    description: '선택한 관심사입니다. 미선택 시 빈 배열입니다.',
    type: InterestResponse,
    isArray: true,
  })
  interests!: InterestResponse[];

  @ApiProperty({
    description: '선호 브랜드 목록입니다. 미선택 시 빈 배열입니다.',
    type: BrandResponse,
    isArray: true,
  })
  preferredBrands!: BrandResponse[];
}

@ApiSchema({ description: '현재 회원의 편집 가능한 프로필과 선택 정보입니다.' })
export class MyProfileResponse extends ProfileFields {
  @ApiProperty({
    type: [String],
    maxItems: 5,
    description:
      '다시 편집할 때 사용할 비공개 사진 키. 기존 외부 URL 사진에는 키가 없다.',
  })
  profileImageObjectKeys!: string[];
}
@ApiSchema({ description: '로그인 회원과 대상 회원의 관계입니다.' })
export class ProfileViewerDto {
  @ApiProperty({ type: Boolean, description: '로그인한 회원 본인인가요?' })
  isMe!: boolean;
  @ApiProperty({
    type: Boolean,
    description: '로그인 회원이 이 회원을 팔로우 중인가요?',
  })
  isFollowing!: boolean;
}
@ApiSchema({ description: '프로필 사진 키를 제외한 회원 공개 정보입니다.' })
export class PublicProfileResponse extends ProfileFields {
  @ApiProperty({ type: ProfileViewerDto, description: '조회자와의 관계' })
  viewer!: ProfileViewerDto;
}
@ApiSchema({ description: '로그인한 회원에게 공개되는 프로필입니다.' })
export class PublicProfileApiResponse extends ApiResponse(
  PublicProfileResponse,
) {}
@ApiSchema({ description: '팔로워 또는 팔로잉 회원 요약입니다.' })
export class FollowListItemDto {
  @ApiProperty({ description: '회원 ID', format: 'uuid', type: String })
  userId!: string;
  @ApiProperty({ description: '등록한 별명', type: String, nullable: true })
  nickname!: string | null;
  @ApiProperty({
    description: '대표 사진 주소',
    type: String,
    format: 'uri',
    nullable: true,
  })
  profileImageUrl!: string | null;
  @ApiProperty({ description: '조회자와의 관계', type: ProfileViewerDto })
  viewer!: ProfileViewerDto;
}
@ApiSchema({ description: '최근 팔로우한 순서의 회원 목록입니다.' })
export class FollowPageResponse extends CursorPageResponse(FollowListItemDto) {}
@ApiSchema({ description: '회원의 소셜 로그인 정보입니다.' })
export class MyAccountResponse {
  @ApiProperty({ description: '가입한 소셜 서비스', enum: ['kakao', 'apple'] })
  provider!: 'kakao' | 'apple';
  @ApiProperty({
    description: '일부를 가린 이메일. 제공되지 않으면 null입니다.',
    type: String,
    nullable: true,
  })
  maskedEmail!: string | null;
}
@ApiSchema({ description: '로그인한 회원의 연결 계정입니다.' })
export class MyAccountApiResponse extends ApiResponse(MyAccountResponse) {}
@ApiSchema({ description: '현재 로그인한 회원의 프로필 조회 결과입니다.' })
export class MyProfileApiResponse extends ApiResponse(MyProfileResponse) {}
