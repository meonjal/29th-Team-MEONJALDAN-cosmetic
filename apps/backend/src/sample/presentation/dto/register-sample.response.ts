import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterSampleResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;
}

export class RegisterSampleApiResponse extends ApiResponse(
  RegisterSampleResponse,
) {}
