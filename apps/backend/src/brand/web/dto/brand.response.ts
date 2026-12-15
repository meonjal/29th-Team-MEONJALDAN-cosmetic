import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';
export class BrandResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: '피치룸' }) name!: string;
  @ApiProperty({ example: 10 }) sortOrder!: number;
}

export class BrandApiResponse extends ApiResponse(BrandResponse) {}
