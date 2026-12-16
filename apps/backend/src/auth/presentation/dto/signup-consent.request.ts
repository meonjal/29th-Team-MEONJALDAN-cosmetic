import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsBoolean, ValidateIf } from 'class-validator';
import {
  SIGNUP_POLICY_VERSION,
  type SignupConsentInput,
} from '../../application';
@ApiSchema({
  description: '최초 가입 시 화면에 제시한 약관 버전과 동의 선택입니다.',
})
export class SignupConsentRequest implements SignupConsentInput {
  @ApiProperty({
    type: String,
    example: SIGNUP_POLICY_VERSION,
    description:
      '화면에 표시한 이용약관·개인정보 수집·이용·마케팅 동의 묶음 버전',
  })
  @IsString()
  policyVersion!: string;
  @ApiProperty({
    type: Boolean,
    example: true,
    description: '최초 가입 시 true 필수',
  })
  @IsBoolean()
  termsAccepted!: boolean;
  @ApiProperty({
    type: Boolean,
    example: true,
    description: '최초 가입 시 true 필수',
  })
  @IsBoolean()
  privacyAccepted!: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description: '마케팅 정보 수신 선택',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsBoolean()
  marketingOptIn?: boolean;
}
