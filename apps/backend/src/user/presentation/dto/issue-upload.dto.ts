import { ApiResponse } from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Min, Max } from 'class-validator';
import { IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES } from '../../application';
@ApiSchema({ description: '프로필 사진 한 장의 업로드 형식과 크기입니다.' })
export class IssueUploadRequest {
  @ApiProperty({
    description:
      'PUT에 사용할 사진 MIME 유형입니다. JPEG, PNG, WebP를 지원합니다.',
    enum: Object.keys(IMAGE_EXTENSIONS),
    example: 'image/jpeg',
  })
  @IsIn(Object.keys(IMAGE_EXTENSIONS))
  contentType!: string;
  @ApiProperty({
    minimum: 1,
    maximum: MAX_UPLOAD_BYTES,
    description: '업로드할 파일의 실제 바이트 수',
  })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  contentLength!: number;
}
@ApiSchema({
  description: '본인 프로필 사진을 직접 업로드하기 위한 임시 주소와 키입니다.',
})
export class IssueUploadResponse {
  @ApiProperty({ description: '비공개 객체 식별 키' }) objectKey!: string;
  @ApiProperty({
    format: 'uri',
    description: '선언한 Content-Type과 바이트 수로 PUT할 임시 URL',
  })
  uploadUrl!: string;
  @ApiProperty({
    description: '서명 URL이 유효한 시간(초)입니다. 만료 시 재발급하세요.',
    example: 300,
  })
  expiresInSeconds!: number;
}

@ApiSchema({ description: '프로필 사진용 PUT URL 발급 결과입니다.' })
export class IssueUploadApiResponse extends ApiResponse(IssueUploadResponse) {}
