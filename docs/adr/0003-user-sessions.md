# 0003. 사용자 웹과 WebView의 서비스 세션

## 배경

사용자 웹과 WebView가 같은 사용자 API를 사용한다. 로그아웃 직후 해당 기기에서 발급받은 인증 정보를 다시 보내도 요청이 거절되어야 한다.

## 결정

카카오·Apple의 ID 토큰으로 외부 신원을 검증한 뒤 PostgreSQL에 서비스 세션을 생성한다. 최초 로그인에서는 회원 생성, 약관 동의, 소셜 계정 연결, nonce 소비와 세션 생성을 한 트랜잭션에 저장한다. 서버는 DB에 세션 ID의 SHA-256 해시를 저장하고 브라우저에는 원문을 호스트 전용 HttpOnly 쿠키로 발급한다.

웹과 WebView는 같은 사이트에서 API를 호출한다. 인증 상태를 변경하는 JSON API와 로그인한 사용자의 쓰기 API는 사용자 지정 헤더를 요구한다. 교차 Origin 호출은 명시적으로 허용한 웹 Origin에만 인증된 CORS 요청을 허용한다. [OWASP의 API용 CSRF 방어 지침](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#employing-custom-request-headers-for-ajaxapi)

### 카카오 웹 로그인

카카오 자격 증명과 인증 처리를 NestJS에 모아 웹과 직접 ID 토큰을 제출하는 클라이언트가 신원 검증·회원가입·세션 발급 로직을 공유한다. Next.js는 기존 웹 주소를 유지하고 요청과 응답을 프록시한다. 브라우저에서 웹 호스트 전용 쿠키를 계속 쓸 수 있다.

브라우저 폼은 시작 요청의 Origin을 등록한 콜백의 Origin과 대조한다. 백엔드는 nonce 원문, 만료 시각, 동의 선택을 담은 10분짜리 HttpOnly 쿠키를 발급하고 그 값의 HMAC을 state로 사용한다. 콜백에서 state와 만료 시각을 확인한 뒤 코드를 교환하고 쿠키를 지운다. 리다이렉트 목적지는 설정한 웹 Origin으로 제한한다.

## 운영 영향

보호 API는 요청마다 주 DB에서 세션의 유효성을 확인한다. 로그아웃은 현재 세션만 삭제하며, 각 기기에서 발급된 세션은 독립적으로 만료된다. 초기 DB 구성과 브라우저 호출 방법은 [DB 설정](../../apps/backend/docs/setup.md)과 [사용자 웹 로그인](../../apps/web/user/AGENTS.md#카카오-로그인과-세션)에 정리한다.
