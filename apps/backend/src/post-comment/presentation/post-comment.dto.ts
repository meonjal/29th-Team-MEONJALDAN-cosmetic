import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsString } from 'class-validator';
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
