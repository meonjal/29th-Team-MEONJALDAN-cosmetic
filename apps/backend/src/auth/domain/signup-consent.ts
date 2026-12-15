// 세 동의 항목 중 하나라도 문구가 바뀌면 묶음 버전을 올린다.
export const SIGNUP_POLICY_VERSION = 'v1';

export interface SignupConsentInput {
  policyVersion: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  marketingOptIn?: boolean;
}

export class InvalidSignupConsent extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super('최초 가입 동의를 확인하세요.');
  }
}

export class SignupConsent {
  private constructor(
    readonly policyVersion: string,
    readonly marketingOptIn: boolean,
  ) {}
  static accept(input?: SignupConsentInput) {
    if (!input)
      throw new InvalidSignupConsent({
        signupConsent: ['최초 가입 시 동의 정보가 필요합니다.'],
      });
    const fields: Record<string, string[]> = {};
    if (input.policyVersion !== SIGNUP_POLICY_VERSION)
      fields['signupConsent.policyVersion'] = ['현재 약관 버전을 확인하세요.'];
    if (input.termsAccepted !== true)
      fields['signupConsent.termsAccepted'] = ['이용약관 동의가 필요합니다.'];
    if (input.privacyAccepted !== true)
      fields['signupConsent.privacyAccepted'] = [
        '개인정보 수집·이용 동의가 필요합니다.',
      ];
    if (
      input.marketingOptIn !== undefined &&
      typeof input.marketingOptIn !== 'boolean'
    )
      fields['signupConsent.marketingOptIn'] = [
        '마케팅 수신 여부는 불리언이어야 합니다.',
      ];
    if (Object.keys(fields).length) throw new InvalidSignupConsent(fields);
    return new SignupConsent(
      SIGNUP_POLICY_VERSION,
      input.marketingOptIn ?? false,
    );
  }
}
