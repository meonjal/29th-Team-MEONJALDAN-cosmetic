import {
  getSchemaPath,
  ApiProperty,
  ApiPropertyOptional,
  ApiSchema,
} from '@nestjs/swagger';
import { IsInt, Min, Max, IsUUID, ValidateIf } from 'class-validator';
import { CursorPageQuery } from '../../app/http/pagination.dto';
import { CursorPageResponse } from '../../app/http/success-response';
import { PostAuthorDto, PostAttachmentDto } from './post-detail.dto';

export class PostPageQuery extends CursorPageQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '페이지당 게시글 수',
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsInt()
  @Min(1)
  @Max(50)
  override limit = 20;
}
export class LatestPostsQuery extends PostPageQuery {
  @ApiPropertyOptional({
    description: '선택한 관심 주제 ID. 생략하면 전체 글입니다.',
    type: String,
    format: 'uuid',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID('4')
  topicId?: string;
}
@ApiSchema({ description: '현재 로그인 회원의 작성 여부와 반응입니다.' })
export class PostSummaryViewerDto {
  @ApiProperty({ type: Boolean, description: '본인 작성 여부' })
  isAuthor!: boolean;
  @ApiProperty({ type: Boolean, description: '좋아요 여부' })
  hasLiked!: boolean;
  @ApiProperty({ type: Boolean, description: '북마크 여부' })
  hasBookmarked!: boolean;
}
@ApiSchema({ description: '게시글 목록에서 보여 주는 요약 정보입니다.' })
export class PostSummaryDto {
  @ApiProperty({ type: String, format: 'uuid', description: '게시글 ID' })
  id!: string;
  @ApiProperty({ type: PostAuthorDto, description: '작성자 공개 정보' })
  author!: PostAuthorDto;
  @ApiProperty({
    type: PostAttachmentDto,
    description: '첫 첨부 사진 또는 영상',
  })
  coverMedia!: PostAttachmentDto;
  @ApiProperty({
    type: Number,
    minimum: 1,
    maximum: 5,
    description: '전체 첨부 수',
  })
  mediaCount!: number;
  @ApiProperty({ type: Number, minimum: 0, description: '좋아요 수' })
  likeCount!: number;
  @ApiProperty({ type: Number, minimum: 0, description: '댓글 수' })
  commentCount!: number;
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: '게시글 작성 시각',
  })
  createdAt!: string;
  @ApiProperty({ type: PostSummaryViewerDto, description: '조회자 상태' })
  viewer!: PostSummaryViewerDto;
}
@ApiSchema({ description: '최근 작성한 순서의 게시글 목록입니다.' })
export class PostListResponse extends CursorPageResponse(PostSummaryDto) {}
@ApiSchema({ description: '저장한 시각과 게시글 요약입니다.' })
export class PostBookmarkSummaryDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: '저장한 게시글 ID',
  })
  postId!: string;
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: '저장한 시각',
  })
  bookmarkedAt!: string;
  @ApiProperty({
    enum: ['AVAILABLE', 'DELETED'],
    description:
      '조회 가능한 글은 AVAILABLE, 작성자가 삭제한 글은 DELETED입니다.',
  })
  status!: 'AVAILABLE' | 'DELETED';
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    oneOf: [
      { $ref: getSchemaPath(PostSummaryDto) },
      { type: 'object', nullable: true, enum: [null] },
    ],
    description: '저장한 글의 요약. 삭제된 경우 null입니다.',
  })
  post!: PostSummaryDto | null;
}
@ApiSchema({ description: '본인이 최근 저장한 순서의 북마크 목록입니다.' })
export class MyBookmarkListResponse extends CursorPageResponse(
  PostBookmarkSummaryDto,
) {}
