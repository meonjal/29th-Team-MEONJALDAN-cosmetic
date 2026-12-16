import { ApiResponse } from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';

@ApiSchema({
  description: '회원 인증 성공 후 쿠키와 함께 반환되는 정보입니다.',
})
export class SocialLoginResponse {
  @ApiProperty({
    description: '소셜 계정과 연결된 서비스 내부 회원 ID입니다.',
    format: 'uuid',
  })
  userId!: string;
  @ApiProperty({ description: '유효 시간(초)', example: 3600 })
  expiresIn!: number;
}

@ApiSchema({
  description:
    '회원 로그인 또는 최초 가입 결과입니다. 세션 값은 쿠키로만 발급합니다.',
})
export class SocialLoginApiResponse extends ApiResponse(SocialLoginResponse) {}
