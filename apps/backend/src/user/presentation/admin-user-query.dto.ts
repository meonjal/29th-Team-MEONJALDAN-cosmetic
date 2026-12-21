import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  Min,
  Max,
  ValidateIf,
  IsUUID,
  Matches,
  IsString,
  IsIn,
  IsDateString,
} from 'class-validator';
import { CursorPageQuery } from '../../app/http/pagination.dto';
import {
  ApiResponse,
  CursorPageResponse,
} from '../../app/http/success-response';
import { InterestResponse } from '../../interest/presentation/dto/interest.response';
import { BrandResponse } from '../../brand/presentation/dto/brand.response';
export class AdminUserSearchRequest extends CursorPageQuery {
  @ApiPropertyOptional({
    description: '페이지당 회원 수',
    type: Number,
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsInt()
  @Min(1)
  @Max(50)
  override limit = 20;
  @ApiPropertyOptional({
    description: '닉네임 일부. 영문 대소문자 무시',
    type: String,
    maxLength: 12,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[^\0]{0,12}$/u)
  query = '';
  @ApiPropertyOptional({
    description: '정확히 일치하는 회원 ID',
    format: 'uuid',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsUUID('4')
  userId?: string;
  @ApiPropertyOptional({
    description: '로그인 제공자',
    enum: ['kakao', 'apple'],
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(['kakao', 'apple'])
  provider?: 'kakao' | 'apple';
  @ApiPropertyOptional({
    description: '가입 시작일 (한국 시간, 포함)',
    format: 'date',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  joinedFrom?: string;
  @ApiPropertyOptional({
    description: '가입 종료일 (한국 시간, 포함)',
    format: 'date',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  joinedTo?: string;
}
@ApiSchema({ description: '관리자가 조회한 회원의 가입 정보' })
class AdminUserSummaryResponse {
  @ApiProperty({ description: '회원 ID', format: 'uuid' }) userId!: string;
  @ApiProperty({ description: '미작성 시 null', type: String, nullable: true })
  nickname!: string | null;
  @ApiProperty({
    description: '연결 계정이 없으면 null',
    type: String,
    nullable: true,
    enum: ['kakao', 'apple'],
  })
  provider!: 'kakao' | 'apple' | null;
  @ApiProperty({
    description: '최초 가입 동의 시각. 기록이 없으면 null',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  joinedAt!: string | null;
}
@ApiSchema({ description: '가입 최신순 회원 검색 결과' })
export class AdminUserPage extends CursorPageResponse(
  AdminUserSummaryResponse,
) {}
@ApiSchema({ description: '회원의 계정, 프로필 및 현재 활동 수' })
class AdminUserDetail extends AdminUserSummaryResponse {
  @ApiProperty({
    description: '연결 계정의 마스킹된 이메일. 확인 불가 시 null',
    type: String,
    nullable: true,
  })
  maskedEmail!: string | null;
  @ApiProperty({ description: '등록된 프로필 사진 수' })
  profilePhotoCount!: number;
  @ApiProperty({ description: '선택한 관심사', type: [InterestResponse] })
  interests!: InterestResponse[];
  @ApiProperty({ description: '선호 브랜드', type: [BrandResponse] })
  preferredBrands!: BrandResponse[];
  @ApiProperty({ description: '미삭제 게시글 수' }) postCount!: number;
  @ApiProperty({ description: '원글과 댓글 모두 남아 있는 작성 댓글 수' })
  commentCount!: number;
  @ApiProperty({ description: '팔로워 수' }) followerCount!: number;
  @ApiProperty({ description: '팔로잉 수' }) followingCount!: number;
}
@ApiSchema({ description: '관리자 회원 상세 조회 결과' })
export class AdminUserDetailResponse extends ApiResponse(AdminUserDetail) {}
