import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { ApiResponse } from '../../app/http/success-response';
@ApiSchema({ description: '게시글 작성자의 현재 공개 정보입니다.' })
export class PostAuthorDto {
  @ApiProperty({ description: '회원 ID', type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({ description: '닉네임', type: String, nullable: true })
  nickname!: string | null;
  @ApiProperty({ description: '대표 사진 URL', type: String, nullable: true })
  profileImageUrl!: string | null;
}
@ApiSchema({ description: '게시글에 연결된 관심사입니다.' })
class PostTopicDto {
  @ApiProperty({ description: '주제 ID', type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({ description: '현재 주제명', type: String }) name!: string;
}
@ApiSchema({ description: '게시글에 첨부한 사진 또는 영상입니다.' })
export class PostAttachmentDto {
  @ApiProperty({ description: '게시글 첨부 ID', type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({
    description: '미디어 유형',
    type: String,
    enum: ['IMAGE', 'VIDEO'],
  })
  mediaType!: 'IMAGE' | 'VIDEO';
  @ApiProperty({ description: '5분간 유효한 조회 주소', type: String })
  url!: string;
  @ApiProperty({ description: '가로 크기(픽셀)', type: Number }) width!: number;
  @ApiProperty({ description: '세로 크기(픽셀)', type: Number })
  height!: number;
  @ApiProperty({
    description: '영상 재생 시간(밀리초)',
    type: Number,
    nullable: true,
  })
  durationMs!: number | null;
  @ApiProperty({
    description: '영상 썸네일 주소',
    type: String,
    nullable: true,
  })
  thumbnailUrl!: string | null;
}
@ApiSchema({ description: '사진 한 장에 지정한 상품 위치입니다.' })
class PostTagPlacementDto {
  @ApiProperty({
    description: '같은 글에 첨부한 사진의 ID',
    type: String,
    format: 'uuid',
  })
  postMediaId!: string;
  @ApiProperty({
    description: '사진 왼쪽에서부터의 가로 비율',
    type: Number,
    minimum: 0,
    maximum: 1,
  })
  x!: number;
  @ApiProperty({
    description: '사진 위쪽에서부터의 세로 비율',
    type: Number,
    minimum: 0,
    maximum: 1,
  })
  y!: number;
}
@ApiSchema({ description: '작성 당시의 상품 정보와 사진 위치입니다.' })
class PostTagDto {
  @ApiProperty({ description: '태그 ID', type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({
    description: '등록 상품 옵션 ID',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  productVariantId!: string | null;
  @ApiProperty({
    description: '탐색 가능한 브랜드 ID',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  brandId!: string | null;
  @ApiProperty({ description: '작성 당시 브랜드명', type: String })
  brandName!: string;
  @ApiProperty({ description: '작성 당시 상품명', type: String })
  productName!: string;
  @ApiProperty({ description: '옵션명', type: String, nullable: true })
  variantName!: string | null;
  @ApiProperty({
    description: '위치를 지정하지 않았거나 기존 글이면 null입니다.',
    type: PostTagPlacementDto,
    nullable: true,
  })
  placement!: PostTagPlacementDto | null;
}
@ApiSchema({ description: '현재 조회한 회원의 반응과 작성자와의 관계입니다.' })
class PostViewerDto {
  @ApiProperty({ description: '본인 작성 여부', type: Boolean })
  isAuthor!: boolean;
  @ApiProperty({ description: '좋아요 등록 여부', type: Boolean })
  hasLiked!: boolean;
  @ApiProperty({ description: '북마크 등록 여부', type: Boolean })
  hasBookmarked!: boolean;
  @ApiProperty({ description: '작성자 팔로우 여부', type: Boolean })
  isFollowingAuthor!: boolean;
}
@ApiSchema({ description: '게시글과 로그인 회원의 반응 상태입니다.' })
class PostDetailDto {
  @ApiProperty({ description: '게시글 ID', type: String, format: 'uuid' })
  id!: string;
  @ApiProperty({ description: '작성 시각', type: String, format: 'date-time' })
  createdAt!: Date;
  @ApiProperty({ description: '본문', type: String, nullable: true }) content!:
    string | null;
  @ApiProperty({ description: '작성자', type: PostAuthorDto })
  author!: PostAuthorDto;
  @ApiProperty({
    description: '관심사 표시 순서와 ID 기준으로 정렬한 주제 목록',
    type: [PostTopicDto],
  })
  topics!: PostTopicDto[];
  @ApiProperty({
    description: '첨부 순서대로 반환하며 첫 항목이 대표 미디어입니다.',
    type: [PostAttachmentDto],
  })
  media!: PostAttachmentDto[];
  @ApiProperty({
    description: '작성 순서대로 정렬한 상품 태그 목록',
    type: [PostTagDto],
  })
  productTags!: PostTagDto[];
  @ApiProperty({ description: '좋아요 수', type: Number }) likeCount!: number;
  @ApiProperty({ description: '댓글 수', type: Number }) commentCount!: number;
  @ApiProperty({ description: '조회 회원의 상태', type: PostViewerDto })
  viewer!: PostViewerDto;
}
@ApiSchema({ description: '게시글 상세 조회 결과입니다.' })
export class PostDetailResponse extends ApiResponse(PostDetailDto) {}
