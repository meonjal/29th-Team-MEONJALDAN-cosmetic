import { Type } from 'class-transformer';
import { SignupConsentRequest } from './signup-consent.request';
import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ValidateNested,
  IsObject,
  IsIn,
  IsJWT,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { SocialProvider } from '../../application';

@ApiSchema({
  description: '제공자별 ID 토큰 검증과 신규 회원 가입에 사용할 정보입니다.',
})
export class SocialLoginRequest {
  @ApiProperty({
    description:
      '인증을 수행한 소셜 제공자입니다. 제공자별 추가 필드를 구분하세요.',
    enum: ['kakao', 'apple'],
    type: String,
  })
  @IsIn(['kakao', 'apple'])
  provider!: SocialProvider;

  @ApiProperty({
    maxLength: 16384,
    description: '제공자의 OpenID Connect ID 토큰',
  })
  @IsJWT()
  @MaxLength(16384)
  idToken!: string;

  @ApiProperty({
    pattern: '^[a-zA-Z0-9_-]{32,128}$',
    description:
      '로그인마다 생성한 난수 원문. 제공자에게는 SHA-256 소문자 hex 값을 nonce로 전송',
    minLength: 32,
    maxLength: 128,
  })
  @Matches(/^[a-zA-Z0-9_-]{32,128}$/)
  rawNonce!: string;

  @ApiPropertyOptional({
    maxLength: 4096,
    description: '카카오 동의 항목 조회용 액세스 토큰',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(4096)
  kakaoAccessToken?: string;

  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Apple 최초 동의 시 받은 표시 이름',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  appleName?: string;
  @ApiPropertyOptional({
    type: SignupConsentRequest,
    description:
      '신규 회원에게 필수. 기존 회원은 생략하며 이 API로 기존 동의를 변경할 수 없습니다.',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => SignupConsentRequest)
  signupConsent?: SignupConsentRequest;
}
