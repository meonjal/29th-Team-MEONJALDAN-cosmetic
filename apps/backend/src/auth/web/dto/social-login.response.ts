import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';

export class SocialLoginResponse {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ description: '서비스 Bearer JWT' }) accessToken!: string;
  @ApiProperty({ description: '유효 시간(초)', example: 3600 })
  expiresIn!: number;
}

export class SocialLoginApiResponse extends ApiResponse(SocialLoginResponse) {}
