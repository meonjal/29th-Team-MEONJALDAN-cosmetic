import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Min, Max } from 'class-validator';
import { ApiResponse } from '../../app/http/success-response';
import { types } from '../application';
@ApiSchema({
  description: '게시글에 첨부할 사진 또는 영상 한 파일의 업로드 요청입니다.',
})
export class IssuePostMediaRequest {
  @ApiProperty({
    description:
      'PUT에 사용할 MIME 유형입니다. JPEG, PNG, WebP, MP4, MOV를 지원합니다.',
    enum: Object.keys(types),
    example: 'video/mp4',
  })
  @IsIn(Object.keys(types))
  contentType!: string;
  @ApiProperty({
    minimum: 1,
    maximum: 52428800,
    example: 120000,
    description: '실제 바이트 수. 이미지 10MiB, 영상 50MiB 이하',
  })
  @IsInt()
  @Min(1)
  @Max(52428800)
  contentLength!: number;
}
@ApiSchema({ description: '검증 전 임시 파일을 업로드할 정보입니다.' })
class PostMediaGrant {
  @ApiProperty({
    description:
      'PUT 후 완료 API의 경로에 전달할 ID입니다. 검증 후 게시글 작성에도 사용합니다.',
    format: 'uuid',
  })
  uploadId!: string;
  @ApiProperty({
    description: '검증 전 임시 파일 키입니다. 게시글에는 uploadId를 보내세요.',
  })
  objectKey!: string;
  @ApiProperty({
    description: '파일 바이너리를 직접 PUT할 임시 서명 URL입니다.',
  })
  uploadUrl!: string;
  @ApiProperty({
    description:
      'PUT URL의 유효 시간(초)입니다. 게시글 첨부 기한과 별개입니다.',
  })
  expiresInSeconds!: number;
}
@ApiSchema({
  description: '첨부 가능 상태로 검증된 사진 또는 영상의 메타데이터입니다.',
})
class PostMediaReady {
  @ApiProperty({
    description: '게시글 작성 시 mediaUploadIds에 넣을 ID입니다.',
    format: 'uuid',
  })
  uploadId!: string;
  @ApiProperty({
    description: 'IMAGE는 사진, VIDEO는 영상입니다.',
    enum: ['IMAGE', 'VIDEO'],
  })
  mediaType!: 'IMAGE' | 'VIDEO';
  @ApiProperty({
    description: 'READY는 검증이 끝나 첨부할 수 있는 상태입니다.',
    enum: ['READY'],
  })
  status!: 'READY';
  @ApiProperty({ description: '검증한 파일 크기(바이트)입니다.' })
  fileSize!: number;
  @ApiProperty({ description: '가로 크기(픽셀)입니다.' }) width!: number;
  @ApiProperty({ description: '세로 크기(픽셀)입니다.' }) height!: number;
  @ApiProperty({
    description: '영상 재생 시간(밀리초). 사진은 null입니다.',
    type: Number,
    nullable: true,
  })
  durationMs!: number | null;
}
@ApiSchema({ description: '게시글 미디어 업로드 권한 발급 결과입니다.' })
export class PostMediaGrantResponse extends ApiResponse(PostMediaGrant) {}
@ApiSchema({
  description: '미디어 검증 성공 결과입니다. 게시글 작성 시 연결이 확정됩니다.',
})
export class PostMediaReadyResponse extends ApiResponse(PostMediaReady) {}
