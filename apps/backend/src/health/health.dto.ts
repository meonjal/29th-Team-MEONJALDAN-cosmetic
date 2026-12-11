import { ApiResponse } from '../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';

export class HealthResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';
}

export class HealthApiResponse extends ApiResponse(HealthResponseDto) {}
