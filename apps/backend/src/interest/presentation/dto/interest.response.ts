import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';
export class InterestResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: '립' }) name!: string;
  @ApiProperty({ example: 10 }) sortOrder!: number;
}

export class MyInterestsApiResponse extends ApiResponse([InterestResponse]) {}

export class InterestApiResponse extends ApiResponse(InterestResponse) {}
