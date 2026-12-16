# 회원 가입과 로그인

[개발 가이드](../README.md) · [공통 규칙](../conventions.md) · [프로필 편집](profile.md)

| 함수          | HTTP                           | 성공 | 다음 단계                              |
| ------------- | ------------------------------ | ---- | -------------------------------------- |
| `socialLogin` | `POST /api/users/social-login` | 200  | 쿠키 발급 후 내 프로필 확인            |
| `logout`      | `POST /api/users/logout`       | 204  | 현재 회원의 로컬 캐시와 화면 상태 정리 |

## 사용자 웹과 WebView에서 카카오로 로그인할 때

웹의 로그인 폼을 `POST /auth/kakao`로 제출한다. Next.js가 백엔드로 전달하고 브라우저가 제공자 인증 화면을 거쳐 `GET /callback`으로 돌아온다. 두 웹 경로는 브라우저 탐색용이며 JSON 클라이언트에서 제외한다. [웹 설정과 프록시 경로](../../../README.md#사용자-웹과-앱의-카카오-로그인)를 참고한다.

- `/`로 돌아오면 `getMyProfile`로 세션을 확인한다.
- `/?login=signup`이면 동의 화면을 보여 준다. 현재 버전을 `signup`에, 사용자가 동의한 필수 항목을 `terms=on`과 `privacy=on`에 넣어 새 로그인 폼을 제출한다. `marketing`은 선택이다.
- `/?login=failed`이면 로그인 실패를 알리고 처음부터 다시 시작한다.

## 제공자 ID 토큰을 직접 받은 클라이언트

1. 인증 시도마다 안전한 난수로 `rawNonce`를 생성하고 SHA-256 소문자 hex 값을 제공자에게 nonce로 보낸다.
2. 발급 후 10분 이내에 `provider`, `idToken`과 해시 전의 `rawNonce`를 `socialLogin`에 전달한다. `kakaoAccessToken`은 카카오에서만, `appleName`은 Apple에서만 전달한다.
3. 신규 회원이 `SIGNUP_CONSENT_REQUIRED`를 받으면 [현재 약관 버전](../../../apps/backend/src/auth/domain/signup-consent.ts)을 확인하고 실제로 받은 동의를 `signupConsent`에 담는다. 필수 두 항목이 true여야 하며 마케팅은 선택이다. 기존 회원은 최초 동의를 변경하지 않는다.
4. 성공 응답에는 `data.userId`와 `data.expiresIn`이 있다. `SOCIAL_CREDENTIAL_INVALID`이면 새 nonce로 인증부터 재시작한다.

로그아웃할 때 세션이 이미 만료된 경우에도 화면에 남은 회원 정보와 개인별 조회 캐시를 비운다.
