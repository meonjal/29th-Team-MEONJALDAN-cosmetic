# 인증 설정과 관리자 복구

[백엔드 실행](setup.md) · [회원 인증 정책](../../../docs/requirements/user/authentication.md) · [관리자 계정 정책](../../../docs/requirements/admin/admin-management.md) · [세션 설계](../../../docs/adr/0003-user-sessions.md) · [웹·모바일 로그인 연동](../../../docs/social-login.md)

## 카카오·Apple 인증

서버에 `KAKAO_CLIENT_ID`(카카오 OIDC를 활성화한 앱의 ID 토큰 aud), `APPLE_CLIENT_ID`(Apple 클라이언트의 Bundle ID 또는 Services ID)을 설정한다. 각 제공자는 설정한 audience 하나를 허용한다.

운영 배포는 HTTPS의 동일 사이트(예: 웹과 API가 같은 도메인의 서브도메인)를 사용한다. 쿠키는 호스트 전용, HttpOnly, SameSite=Lax이며 운영 환경에서 Secure를 적용한다. 서로 다른 Origin이라면 `WEB_ORIGINS`에 신뢰하는 웹 Origin을 쉼표로 나열한다. WebView는 그 웹 URL을 로드한다. 개발 기본값은 localhost의 4200·4300 포트다.

### 카카오 리다이렉트 설정

[백엔드 환경 변수](../.env.example)에 `KAKAO_CLIENT_ID`(REST API 키), `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI`를 설정한다. 카카오 개발자 콘솔에서 OIDC를 활성화하고 사용자 웹의 `/callback` 주소를 리다이렉트 URI로 똑같이 등록한다. 로컬 예시는 `http://localhost:4200/callback`이며 운영에서는 HTTPS를 사용한다.

기존 배포를 전환할 때는 현재 카카오 설정 세 값을 그대로 백엔드의 `BACKEND_ENV`에 반영하고 백엔드부터 배포한다. 웹 배포와 로그인 확인 후 이전 웹 배포로 롤백할 필요가 없어지면 웹의 카카오 설정을 정리한다.

### 인증 검증과 가입 처리

인증을 다시 시작할 때는 새 난수를 사용한다. 카카오 토큰의 발급 시각이 서버보다 최대 5초 앞서는 경우를 허용하되 만료 시각과 발급 후 10분 제한은 유지한다. 세션 저장에 실패하면 가입 처리와 난수 소비도 롤백된다.

최초 가입 시 [약관 버전](../src/auth/domain/signup-consent.ts)과 사용자가 확인한 동의 내용을 일치시킨다. 이용약관, 개인정보 수집·이용 안내, 마케팅 동의 문구가 바뀌면 묶음 버전을 갱신한다.

`pnpm nx e2e backend`는 Docker에서 별도 PostgreSQL을 띄우고 테스트용 RSA 키와 모의 제공자 응답으로 인증을 검증한다.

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
