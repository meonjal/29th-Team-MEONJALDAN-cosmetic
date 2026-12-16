import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Min, Max } from 'class-validator';
import { ApiResponse } from '../../app/http/success-response';
import { types } from '../application';
export class IssuePostMediaRequest {
  @ApiProperty({ enum: Object.keys(types), example: 'video/mp4' })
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
class PostMediaGrant {
  @ApiProperty({ format: 'uuid' }) uploadId!: string;
  @ApiProperty() objectKey!: string;
  @ApiProperty() uploadUrl!: string;
  @ApiProperty() expiresInSeconds!: number;
}
class PostMediaReady {
  @ApiProperty({ format: 'uuid' }) uploadId!: string;
  @ApiProperty({ enum: ['IMAGE', 'VIDEO'] }) mediaType!: 'IMAGE' | 'VIDEO';
  @ApiProperty({ enum: ['READY'] }) status!: 'READY';
  @ApiProperty() fileSize!: number;
  @ApiProperty() width!: number;
  @ApiProperty() height!: number;
  @ApiProperty({ type: Number, nullable: true }) durationMs!: number | null;
}
export class PostMediaGrantResponse extends ApiResponse(PostMediaGrant) {}
export class PostMediaReadyResponse extends ApiResponse(PostMediaReady) {}
