# 관리자 회원 조회 설계

[이슈 #87](https://github.com/meonjal/29th-Team-MEONJALDAN-cosmetic/issues/87) · [요구사항](../../requirements/admin/user-query.md) · [공통 규약](../../api-conventions.md) · [관리자 상품 조회](2026-12-18-admin-product-query-design.md)

## 모델과 책임

회원은 기존 User이고 조회 주체는 Admin이다. AdminUser라는 새 계정이나 수명 주기를 만들지 않는다. 회원 도메인 안에 조회 전용 AdminUserQueryModule을 두고 AdminUserQueryController → AdminUserQueryUseCase → AdminUserQueryPort → PostgreSQL 조회 어댑터로 구성한다. 반환 모델은 AdminUserSummary와 AdminUserDetail이다. 회원용 viewer, 본인 여부, 팔로우 가능 여부는 만들지 않는다.

[관리자 앱](../../../apps/backend/src/app/admin-api.module.ts)과 [통합 앱](../../../apps/backend/src/app/app.module.ts)에만 모듈을 연결한다. 회원용 컨트롤러와 사진 정리 작업이 포함된 [UserModule](../../../apps/backend/src/user/user.module.ts) 전체를 관리자 앱으로 가져오지 않는다. 조회는 회원 레코드나 관계를 변경하거나 누락된 연결을 복구하지 않는다.

## 경로와 인증

| 관리자 GET          | operationId    | 성공                              |
| ------------------- | -------------- | --------------------------------- |
| /api/users          | listAdminUsers | data 배열과 pagination.nextCursor |
| /api/users/{userId} | getAdminUser   | data 단건                         |

- @AdminEndpoint('users')와 기존 AdminGuard를 적용한다. 일반 회원 쿠키는 관리자 인증에 사용할 수 없다. 세션 누락·만료는 401 ADMIN_UNAUTHORIZED, 비밀번호 변경 의무는 403 ADMIN_PASSWORD_CHANGE_REQUIRED다. GET에 별도 CSRF 헤더를 요구하지 않는다. 응답에 Cache-Control: private, no-store를 적용한다.
- [공통 Worker 라우팅](../../../infra/cloudflare/api-routes.mjs)에 users 목록과 UUID 한 구간의 상세만 정확히 추가한다. 후행 슬래시 하나를 허용한다. GET과 GET용 OPTIONS만 관리자에게 전달하고 다른 메서드는 해당 관리자 경로에서 차단한다. [사용자 Worker](../../../infra/cloudflare/user-api/worker.mjs)에서도 이 두 조회 경로를 차단한다. users 접두사 전체를 관리자 전용으로 지정하지 않는다.
- /api/users/me/*, /api/users/social-login, /api/users/logout, /api/users/{id}/profile, follow, followers, followings, posts는 기존 사용자 경로다. 관리자 Worker에서 모두 404여야 한다. 기존 /api/admins와 별개다.
- 관리자 요청의 인증 후 형식 오류는 400, 유효한 미등록 ID의 목록 검색은 200과 빈 배열, 상세는 404 USER_NOT_FOUND다. UUID 모양이 아닌 경로는 외부 Worker가 먼저 404로 거절할 수 있다. 명세에는 관리자와 통합 앱에만 두 작업을 노출한다.

## 목록 계약

| 선택 쿼리            | 정책                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| query                | 앞뒤 공백 제거 후 0~12 코드 포인트. 빈 값은 해제, NUL 거절. 닉네임만 영문 대소문자 무시 부분 일치. %, _, 역슬래시는 일반 문자다. |
| userId               | UUID v4 완전 일치. 상세 경로도 같은 규칙이다.                                                                                    |
| provider             | kakao 또는 apple 하나. 기존 social_accounts 값과 같다.                                                                           |
| joinedFrom, joinedTo | 실제 달력에 존재하는 YYYY-MM-DD. 한국 시간 시작일 0시 이상, 종료일 다음 날 0시 미만. 같은 날 허용, 역순 거절.                    |
| limit, cursor        | 기본 20, 정수 1~50. 첫 요청은 cursor 생략.                                                                                       |

미지원·중복 키와 유효하지 않은 조건은 400이다. 모든 조건은 AND이며 다른 회원의 이메일이나 이름으로 검색 범위를 넓히지 않는다. 정렬은 joinedAt DESC NULLS LAST, userId DESC로 고정한다. 총건수는 계산하지 않는다.

커서는 버전, 관리자 회원 목록 구분값, 정규화한 검색 조건의 고정 순서 SHA-256 요약, 마지막 반환 행의 가입 시각(UTC 마이크로초 또는 null)과 UUID를 담는다. 검색어는 trim과 영문 소문자화, UUID는 소문자화하고 생략한 조건은 null이다. limit만 변경할 수 있다. 잘못된 형식·범위·다른 종류나 조건의 커서는 400이다. 커서와 무관하게 매 요청 인증한다.

- 시각이 있는 경계 뒤에서는 더 이른 시각, 같은 시각의 더 작은 ID, 시각이 없는 행을 읽는다. null 경계 뒤에서는 null 행 중 더 작은 ID만 읽는다.
- limit + 1건을 읽어 초과 행이 있을 때만 nextCursor를 준다. 경계 행을 다시 조회하지 않는다. 요청 사이 스냅샷은 고정하지 않는다. 새 가입이나 닉네임 변경으로 검색 결과가 바뀌면 첫 페이지부터 새로 조회한다.

## 데이터 원천과 개인정보

[스키마](../../../apps/backend/src/app/schema.ts)의 users를 기준으로 user_consents와 social_accounts를 각각 user_id로 LEFT JOIN한다. 두 관계는 각 회원당 최대 한 행이다. 가입 트랜잭션이 최초 동의를 한 번만 저장하므로 user_consents.accepted_at을 joinedAt으로 사용한다. 가입 기록이 없는 기존 행에는 임의의 시각을 채우지 않는다. 기간 필터는 null을 제외하고 제공자 조건도 일치하는 연결만 허용한다.

| 조회 모델          | 필드와 원천                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AdminUserSummary   | userId, nickname 또는 null, provider 또는 null, joinedAt 또는 null. 시각은 UTC ISO 8601이다.                                                                     |
| AdminUserDetail    | 요약 필드 전체와 maskedEmail, profilePhotoCount, interests, preferredBrands, postCount, commentCount, followerCount, followingCount                              |
| 관심사·선호 브랜드 | 기존 [회원 조회](../../../apps/backend/src/user/infra-persistence/query/user-query.adapter.ts)와 같이 id, name, sortOrder를 sortOrder, id 오름차순으로 반환한다. |

- 목록에서는 이메일과 활동 데이터를 읽지 않는다. 상세에서 연결 계정이 있을 때만 [기존 마스킹 함수](../../../apps/backend/src/user/domain/masked-email.ts)를 적용한다. 이메일 누락·형식 오류·연결 누락은 null이다. 원문 이메일은 어댑터 밖으로 전달하지 않는다. 실명, 전화번호, 제공자 subject, 토큰, 사진 URL과 저장 키, 약관·마케팅 동의 내역을 응답에 포함하지 않는다. 요청 로그에 검색어·커서나 응답 본문을 남기지 않는다.
- 사진 수는 대표 URL 유무, 추가 URL 배열 길이, 저장 키 배열 길이를 합산한다. 사진을 다운로드하거나 서명 URL을 발급하지 않는다.
- 상세는 단일 SQL 스냅샷에서 독립 서브쿼리로 계산한다. 미삭제 본인 글, 댓글과 원글이 모두 미삭제인 본인 댓글, user_follows의 followee_id 일치 수와 follower_id 일치 수를 각각 센다. 여러 관계를 펼쳐 곱집합을 만들지 않는다.
- users에 이용 상태가 없고 user_sessions에는 토큰 해시와 만료 시각만 있다. 관리자 로그인 이력은 회원의 이력이 아니다. status, lastLoginAt, 로그인 이력 경로는 제공하지 않는다. 향후 별도의 상태 전환과 로그인 이벤트 보존 정책이 필요하다.

## 구현과 검증 계획

1. 백엔드 조회와 단위·E2E, 관리자 및 통합 OpenAPI와 생성 클라이언트를 한 PR로 검증한다. 새 업무 테이블이나 가입 쓰기 변경은 계획하지 않는다. Worker 경로 변경과 테스트를 같은 이슈에 연결한다. 백엔드 배포 이후 관리자 Worker를 공개하고 양쪽 Worker의 접근 경계를 확인한다. 문제 발생 시 새 라우팅부터 되돌린다.
2. 미인증·회원 쿠키만 존재·세션 만료·비밀번호 변경 의무, 관리자 정상 조회, 기존 회원 경로와 GET 사전 요청을 검증한다. 이메일 첫 부분이 1자·3자·4자이거나 Apple 릴레이 주소일 때의 마스킹 및 민감 필드 부재를 검사한다.
3. 검색어 0·1·12·13자, 특수문자, 잘못된 UUID·제공자, 윤년과 자정 전후 1마이크로초, 역전 기간, limit 0·1·50·51, 다른 필터의 커서를 검증한다. 동일 시각과 미상 행을 여러 페이지로 나눠 누락·중복을 확인한다.
4. 가입·닉네임 변경·댓글 및 원글 삭제·팔로우 해제와 조회를 겹쳐 단일 응답의 일관성을 확인한다. 재로그인 후 가입 시각 불변, 프로필 미작성·계정 누락, 다수 관심사와 브랜드의 집계 중복을 확인한다.
5. PostgreSQL 17에서 회원 10만 명 이상과 활동 편중 데이터를 넣고 첫 페이지·깊은 커서·1자 검색·희소 검색·ID·기간과 제공자 복합 조건·상세의 p50/p95, SQL 수와 EXPLAIN (ANALYZE, BUFFERS)를 기록한다. 가입 시각 정렬과 댓글 작성자 집계의 스캔 비용을 확인해 필요한 인덱스만 추가한다. 전체 E2E와 배포 후 명세·인증·교차 도메인 검증을 이슈에 남긴다.
