# 웹·모바일 소셜 로그인 연동

[회원 가입 정책](requirements/user/authentication.md) · [API 공통 규약](api-conventions.md) · [백엔드 인증 설정](../apps/backend/docs/authentication.md)

사용자 웹과 앱의 WebView는 브라우저 리다이렉트 흐름을 사용한다. 클라이언트가 제공자 ID 토큰을 직접 받은 경우에는 아래의 토큰 전달 절차를 따른다.

## 사용자 웹과 WebView의 카카오 로그인

먼저 백엔드에서 카카오 리다이렉트 주소를 설정한다. [사용자 웹 환경 변수](../apps/web/user/.env.example)에는 `API_ORIGIN`만 설정한다.

Next.js가 로그인 폼의 `POST /auth/kakao`와 `GET /callback`을 각각 NestJS의 `/api/auth/kakao`와 `/api/auth/kakao/callback`으로 프록시한다. 두 경로는 브라우저 리다이렉트 전용으로 JSON API 명세에서 제외한다. 백엔드가 폼의 Origin과 가입 동의를 확인하고, 콜백에서 state와 유효 시간을 검증한 뒤 인가 코드를 교환해 기존 로그인 유스케이스를 호출한다. 서비스가 신규 계정으로 응답하면 필수·선택 동의를 표시하고 새 로그인 요청으로 가입을 완료한다. 브라우저와 WebView는 같은 Origin의 `/api`로 내 프로필을 조회하거나 로그아웃한다.

로컬 Android 에뮬레이터가 호스트의 루프백 주소를 사용할 때는 실제 웹 포트를 `adb reverse tcp:4200 tcp:4200`처럼 연결한다. Expo Go에서 Metro도 루프백으로 접근한다면 8081 포트도 연결한다. iOS는 Metro 실행 후 `pnpm nx run mobile:open-ios`로 프로젝트를 연다. `EXPO_PUBLIC_WEB_URL`과 등록한 콜백은 같은 호스트·포트를 사용해야 한다.

## 제공자 ID 토큰을 직접 받은 경우

1. 클라이언트는 로그인마다 안전한 난수 32바이트를 생성해 base64url 패딩 없이 또는 hex로 인코딩한다. 이 문자열이 `rawNonce`다. 문자열의 SHA-256 해시를 소문자 hex로 변환해 제공자의 로그인 요청에 `nonce`로 전달한다.
2. 발급 후 10분 이내에 `POST /api/users/social-login`으로 `provider`(`kakao` 또는 `apple`), `idToken`, `rawNonce`를 JSON으로 보낸다. 카카오는 선택 필드 `kakaoAccessToken`을 함께 보내면 동의한 이름·전화번호·이메일·프로필 이미지를 UserInfo에서 읽는다. Apple 최초 동의 시 받은 표시 이름은 `appleName`으로 전달한다.
3. 최초 가입 시 제공된 프로필을 저장하고 없는 항목은 `null`로 둔다. 같은 제공자와 계정 ID로 로그인하면 기존 프로필을 보존한다. Apple 표시 이름과 이메일은 계정 식별이나 본인 확인에 쓰지 않는다.

## 최초 가입과 재시도

가입 여부를 모르면 동의 없이 먼저 로그인할 수 있다. 신규 계정에서 동의 객체가 없거나 필수 항목을 거절하거나 버전이 다르면 HTTP 400 `SIGNUP_CONSENT_REQUIRED`와 필드별 오류를 반환한다. 필수 입력의 타입·형식 오류는 `VALIDATION_FAILED`다. 가입이 롤백되므로 유효기간 안에서는 동의를 받아 같은 인증 정보로 재시도할 수 있다. 마케팅 수신을 생략하면 false로 저장한다. 회원별 최초 동의 시각은 DB에서 기록한다. 이후 로그인에서는 동의 객체를 생략하며 기존 선택과 동의 시각을 보존한다.

인증 자체를 다시 시작할 때는 이전 난수를 재사용하지 않는다.
