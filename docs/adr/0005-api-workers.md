# 0005. 사용자와 관리자 API의 외부 주소 및 Worker 분리

## 배경

기존 Worker가 요청 경로를 보고 두 API를 선택했다. 웹 두 곳에서 같은 주소를 사용해 어느 웹에서도 두 API에 요청할 수 있었고, 외부 준비 상태 검사는 사용자 API에만 도달했다.

## 결정

두 API의 Worker 이름과 workers.dev 주소, 배포 설정과 VPC 바인딩을 분리한다. 각각 담당 VPC 서비스 하나에만 연결한다. 두 서비스는 기존 관리형 터널과 PostgreSQL을 공유한다. 브라우저의 같은 출처 요청과 세션 쿠키 경로, API 계약은 유지한다. 웹 빌드마다 대상 Worker의 응답과 반대편 경로 차단을 [검사](../../tools/scripts/deploy/verify-worker.sh)한다.

## 영향

각 API의 외부 상태를 독립적으로 검사하고 Worker를 개별 배포·복구할 수 있다. 공용 전송 코드 변경은 두 Worker를 따로 배포해야 모두 반영된다. 터널 또는 호스트 장애는 양쪽에 영향을 준다. 관리자 도메인 자체는 공개되며 관리자 인증과 CSRF 검증은 서버가 담당한다. Cloudflare Access를 추가하려면 Vercel 서버의 인증 전달과 외부 점검 정책을 함께 설계한다.

[배포 및 검증 방법](../deployment.md#api-worker-배포)
