# 0003. 사용자 웹과 WebView의 서비스 세션

## 배경

사용자 웹과 WebView가 같은 사용자 API를 사용한다. 로그아웃 직후 해당 기기에서 발급받은 인증 정보를 다시 보내도 요청이 거절되어야 한다.

## 결정

카카오·Apple의 ID 토큰으로 외부 신원을 검증한 뒤 PostgreSQL에 서비스 세션을 생성한다. 최초 로그인에서는 회원 생성, 약관 동의, 소셜 계정 연결, nonce 소비와 세션 생성을 한 트랜잭션에 저장한다. 서버는 DB에 세션 ID의 SHA-256 해시를 저장하고 브라우저에는 원문을 호스트 전용 HttpOnly 쿠키로 발급한다.

웹과 WebView는 같은 사이트에서 API를 호출한다. 인증 상태를 변경하는 API와 로그인한 사용자의 쓰기 API는 사용자 지정 헤더를 요구한다. 교차 Origin 호출은 명시적으로 허용한 웹 Origin에만 인증된 CORS 요청을 허용한다. [OWASP의 API용 CSRF 방어 지침](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#employing-custom-request-headers-for-ajaxapi)

## 운영 영향

보호 API는 요청마다 주 DB에서 세션의 유효성을 확인한다. 로그아웃은 현재 세션만 삭제하며, 각 기기에서 발급된 세션은 독립적으로 만료된다. 초기 DB 구성과 브라우저 호출 방법은 [README](../../README.md)에 정리한다.
