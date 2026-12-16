# 인증 설정과 관리자 복구

[백엔드 실행](setup.md) · [회원 인증 정책](../requirements/user/authentication.md) · [관리자 계정 정책](../requirements/admin/admin-management.md) · [세션 설계](../adr/0003-user-sessions.md)

## 카카오·Apple 인증

서버에 `KAKAO_CLIENT_ID`(카카오 OIDC를 활성화한 앱의 ID 토큰 aud), `APPLE_CLIENT_ID`(Apple 클라이언트의 Bundle ID 또는 Services ID)을 설정한다. 각 제공자는 설정한 audience 하나를 허용한다.

운영 배포는 HTTPS의 동일 사이트(예: 웹과 API가 같은 도메인의 서브도메인)를 사용한다. 쿠키는 호스트 전용, HttpOnly, SameSite=Lax이며 운영 환경에서 Secure를 적용한다. 서로 다른 Origin이라면 `WEB_ORIGINS`에 신뢰하는 웹 Origin을 쉼표로 나열한다. WebView는 그 웹 URL을 로드한다. 개발 기본값은 localhost의 4200·4300 포트다.

### 제공자 토큰을 직접 받는 경우

1. 클라이언트는 로그인마다 안전한 난수 32바이트를 생성해 base64url 패딩 없이 또는 hex로 인코딩한다. 이 문자열이 `rawNonce`다. 문자열의 SHA-256 해시를 소문자 hex로 변환해 제공자의 로그인 요청에 `nonce`로 전달한다.
2. 발급 후 10분 이내에 `POST /api/users/social-login`으로 `provider`(`kakao` 또는 `apple`), `idToken`, `rawNonce`를 JSON으로 보낸다. 카카오는 선택 필드 `kakaoAccessToken`을 함께 보내면 동의한 이름·전화번호·이메일·프로필 이미지를 UserInfo에서 읽는다. Apple 최초 동의 시 받은 표시 이름은 `appleName`으로 전달한다.
3. 최초 가입 시 제공된 프로필을 저장하고 없는 항목은 `null`로 둔다. 같은 제공자와 계정 ID로 로그인하면 기존 프로필을 보존한다. Apple 표시 이름과 이메일은 계정 식별이나 본인 확인에 쓰지 않는다.

인증을 다시 시작할 때는 새 난수를 사용한다. 카카오 토큰의 발급 시각이 서버보다 최대 5초 앞서는 경우를 허용하되 만료 시각과 발급 후 10분 제한은 유지한다. 세션 저장에 실패하면 가입 처리와 난수 소비도 롤백된다.

최초 가입 시 [약관 버전](../../apps/backend/src/auth/domain/signup-consent.ts)과 사용자가 확인한 동의 내용을 일치시킨다. 이용약관, 개인정보 수집·이용 안내, 마케팅 동의 문구가 바뀌면 묶음 버전을 갱신한다.

가입 여부를 모르면 동의 없이 먼저 로그인할 수 있다. 신규 계정에서 동의 객체가 없거나 필수 항목을 거절하거나 버전이 다르면 HTTP 400 `SIGNUP_CONSENT_REQUIRED`와 필드별 오류를 반환한다. 필수 입력의 타입·형식 오류는 `VALIDATION_FAILED`다. 가입이 롤백되므로 유효기간 안에서는 동의를 받아 같은 인증 정보로 재시도할 수 있다. 마케팅 수신을 생략하면 false로 저장한다. 회원별 최초 동의 시각은 DB에서 기록한다. 이후 로그인에서는 동의 객체를 생략하며 기존 선택과 동의 시각을 보존한다.

`pnpm nx e2e backend`는 Docker에서 별도 PostgreSQL을 띄우고 테스트용 RSA 키와 모의 제공자 응답으로 인증을 검증한다.

### 사용자 웹과 앱의 카카오 로그인

[백엔드 환경 변수](../../apps/backend/.env.example)에 `KAKAO_CLIENT_ID`(REST API 키), `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI`를 설정한다. 카카오 개발자 콘솔에서 OIDC를 활성화하고 사용자 웹의 `/callback` 주소를 리다이렉트 URI로 똑같이 등록한다. 로컬 예시는 `http://localhost:4200/callback`이며 운영에서는 HTTPS를 사용한다. [사용자 웹 환경 변수](../../apps/web/user/.env.example)에는 `API_ORIGIN`만 설정한다.

기존 배포를 전환할 때는 현재 카카오 설정 세 값을 그대로 백엔드의 `BACKEND_ENV`에 반영하고 백엔드부터 배포한다. 웹 배포와 로그인 확인 후 이전 웹 배포로 롤백할 필요가 없어지면 웹의 카카오 설정을 정리한다.

Next.js가 로그인 폼의 `POST /auth/kakao`와 `GET /callback`을 각각 NestJS의 `/api/auth/kakao`와 `/api/auth/kakao/callback`으로 프록시한다. 두 경로는 브라우저 리다이렉트 전용으로 JSON API 명세에서 제외한다. 백엔드가 폼의 Origin과 가입 동의를 확인하고, 콜백에서 state와 유효 시간을 검증한 뒤 인가 코드를 교환해 기존 로그인 유스케이스를 호출한다. 서비스가 신규 계정으로 응답하면 필수·선택 동의를 표시하고 새 로그인 요청으로 가입을 완료한다. 브라우저와 WebView는 같은 Origin의 `/api`로 내 프로필을 조회하거나 로그아웃한다.

로컬 Android 에뮬레이터가 호스트의 루프백 주소를 사용할 때는 실제 웹 포트를 `adb reverse tcp:4200 tcp:4200`처럼 연결한다. Expo Go에서 Metro도 루프백으로 접근한다면 8081 포트도 연결한다. iOS는 Metro 실행 후 `pnpm nx run mobile:open-ios`로 프로젝트를 연다. `EXPO_PUBLIC_WEB_URL`과 등록한 콜백은 같은 호스트·포트를 사용해야 한다.

## 관리자 로그인과 계정 복구

관리자와 일반 사용자의 세션은 독립적이다. 모든 관리자가 같은 권한을 가지며 공개 회원가입은 없다. Node.js 24.7 이상에서 실행한다. 로컬 전용 PostgreSQL에 마이그레이션을 적용하고, 같은 DB의 PG 환경 변수를 설정한 뒤 다음 명령을 실행한다.

```bash
pnpm nx run backend:build-admin-api
pnpm admin:create operator "운영자"
```

명령이 한 번 출력하는 임시 비밀번호를 안전하게 전달한다. 로그인 직후 새 비밀번호(10~128자)로 변경하고 다시 로그인한다. 운영 컨테이너 안에서는 `node apps/backend/dist/main.js admin:create operator "운영자"`를 사용한다. API 전환 시 관리자 웹과 세션 인증을 함께 적용한다.

관리자 전원이 잠긴 경우 대상 DB에 접근 권한이 있는 운영자가 위와 같은 빌드와 환경 설정을 확인하고 `pnpm admin:unlock operator`를 실행한다. `operator`는 복구 대상의 실제 로그인 아이디로 바꾼다. 비활성 계정은 별도로 활성화해야 한다.

- 세션은 최대 8시간, 미활동 30분이다. 인증할 때 DB 시각으로 만료 여부를 확인하면서 마지막 활동 시각을 갱신한다. CSRF 검증에 실패한 요청은 세션을 연장하지 않는다.
- 로그인과 비밀번호 변경은 연결 IP와 정규화한 아이디 조합별로 1분에 40회까지 허용한다. 여러 아이디에 걸친 요청은 연결 IP당 1분에 총 240회까지 허용한다. 두 한도는 프로세스별로 적용한다. 전달 헤더를 신뢰하지 않으며, 프록시를 경유하면 이력에는 프록시 IP가 남고 전체 한도는 공유한다.
