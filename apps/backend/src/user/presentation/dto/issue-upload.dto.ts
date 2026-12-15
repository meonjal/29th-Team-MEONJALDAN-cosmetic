import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Min, Max } from 'class-validator';
import { IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES } from '../../application';
export class IssueUploadRequest {
  @ApiProperty({ enum: Object.keys(IMAGE_EXTENSIONS), example: 'image/jpeg' })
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
export class IssueUploadResponse {
  @ApiProperty({ description: '비공개 객체 식별 키' }) objectKey!: string;
  @ApiProperty({
    format: 'uri',
    description: '선언한 Content-Type과 바이트 수로 PUT할 임시 URL',
  })
  uploadUrl!: string;
  @ApiProperty({ example: 300 }) expiresInSeconds!: number;
}

export class IssueUploadApiResponse extends ApiResponse(IssueUploadResponse) {}
