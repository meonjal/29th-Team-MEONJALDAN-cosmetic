import { CursorPageQuery } from '../../app/http/pagination.dto';
import { CursorPageResponse } from '../../app/http/success-response';
import { ApiPropertyOptional, ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Min, Max, IsInt, IsString } from 'class-validator';
import { ApiResponse } from '../../app/http/success-response';

@ApiSchema({
  description:
    '게시글에 직접 등록할 텍스트 댓글입니다. 첨부 파일과 대댓글은 지원하지 않습니다.',
})
export class CreatePostCommentRequest {
  @ApiProperty({
    description:
      '앞뒤 공백 제거 후 1~200자입니다. 이모지와 본문 내부 줄바꿈을 유지합니다.',
    minLength: 1,
    maxLength: 200,
    example: '발색이 예뻐요! 😊',
  })
  @IsString()
  content!: string;
}

@ApiSchema({ description: '새 댓글의 식별자와 작성 시각입니다.' })
class CreatedPostComment {
  @ApiProperty({ description: '댓글 식별자입니다.', format: 'uuid' })
  id!: string;

  @ApiProperty({
    description: '댓글 작성 시각입니다. ISO 8601 형식입니다.',
    type: String,
    format: 'date-time',
  })
  createdAt!: Date;
}
@ApiSchema({ description: '댓글 작성에 성공한 결과입니다.' })
export class CreatePostCommentResponse extends ApiResponse(
  CreatedPostComment,
) {}

@ApiSchema({ description: '편집할 본문과 조회 시 받은 버전입니다.' })
export class UpdatePostCommentRequest extends CreatePostCommentRequest {
  @ApiProperty({
    description: '조회한 댓글 버전',
    minimum: 1,
    maximum: 2147483647,
  })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  expectedVersion!: number;
}
export class CommentPageRequest extends CursorPageQuery {
  @ApiPropertyOptional({
    type: Number,
    description: '한 번에 가져올 댓글 수',
    minimum: 1,
    maximum: 50,
    default: 20,
  })
  @IsInt()
  @Min(1)
  @Max(50)
  override limit = 20;
}
@ApiSchema({ description: '저장된 댓글 본문과 편집 정보입니다.' })
class EditedPostComment {
  @ApiProperty({ description: '댓글 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '일반 텍스트 본문' }) content!: string;
  @ApiProperty({ description: '현재 버전', minimum: 1 }) version!: number;
  @ApiProperty({
    description: '마지막 편집 시각. 미수정이면 null',
    type: String,
    format: 'date-time',
    nullable: true,
  })
  editedAt!: Date | null;
}
@ApiSchema({ description: '댓글 수정 결과입니다.' })
export class UpdatePostCommentResponse extends ApiResponse(EditedPostComment) {}
@ApiSchema({ description: '댓글 작성자의 공개 프로필입니다.' })
class CommentAuthor {
  @ApiProperty({ description: '작성자 회원 ID', format: 'uuid' }) id!: string;
  @ApiProperty({ description: '현재 별명', type: String, nullable: true })
  nickname!: string | null;
  @ApiProperty({
    description: '대표 프로필 사진 주소',
    type: String,
    nullable: true,
  })
  profileImageUrl!: string | null;
  @ApiProperty({ description: '글쓴이가 작성한 댓글 여부' })
  isPostAuthor!: boolean;
}
@ApiSchema({ description: '현재 회원의 댓글 소유 여부입니다.' })
class CommentViewer {
  @ApiProperty({ description: '본인이 작성한 댓글 여부' }) isAuthor!: boolean;
}
@ApiSchema({ description: '게시글에 등록된 댓글입니다.' })
class PostCommentItem extends EditedPostComment {
  @ApiProperty({
    description: '최초 작성 시각',
    type: String,
    format: 'date-time',
  })
  createdAt!: Date;
  @ApiProperty({ description: '작성자 정보', type: CommentAuthor })
  author!: CommentAuthor;
  @ApiProperty({ description: '조회자 정보', type: CommentViewer })
  viewer!: CommentViewer;
}
@ApiSchema({ description: '작성순 댓글 목록입니다.' })
export class PostCommentPage extends CursorPageResponse(PostCommentItem) {}
