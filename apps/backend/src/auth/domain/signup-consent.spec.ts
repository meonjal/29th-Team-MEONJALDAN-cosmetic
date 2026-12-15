import { SIGNUP_POLICY_VERSION, SignupConsent } from './signup-consent';

describe('최초 가입 동의', () => {
  const required = {
    policyVersion: SIGNUP_POLICY_VERSION,
    termsAccepted: true,
    privacyAccepted: true,
  };
  it('현재 버전의 두 필수 동의를 받고 마케팅은 명시적인 선택만 반영한다', () => {
    for (const marketingOptIn of [undefined, false, true]) {
      expect(
        SignupConsent.accept({ ...required, marketingOptIn }),
      ).toMatchObject({
        policyVersion: SIGNUP_POLICY_VERSION,
        marketingOptIn: marketingOptIn === true,
      });
    }
  });
  it('거절한 필수 항목과 오래된 약관 버전을 함께 알려 준다', () => {
    expect(() =>
      SignupConsent.accept({
        policyVersion: 'old',
        termsAccepted: false,
        privacyAccepted: false,
      }),
    ).toThrow(
      expect.objectContaining({
        fields: {
          'signupConsent.termsAccepted': expect.any(Array),
          'signupConsent.privacyAccepted': expect.any(Array),
          'signupConsent.policyVersion': expect.any(Array),
        },
      }),
    );
  });
});
