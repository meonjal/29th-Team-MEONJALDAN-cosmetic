import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';

export class GetSampleResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '토너' })
  name!: string;
}

export class GetSampleApiResponse extends ApiResponse(GetSampleResponse) {}
