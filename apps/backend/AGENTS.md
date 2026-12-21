# backend (NestJS)

루트 [AGENTS.md](../../AGENTS.md)를 먼저 따른다.

## 작업 순서

1. [요구사항과 용어](../../docs/README.md)에서 해당 업무의 목표와 예외를 확인한다.
2. [아키텍처](docs/architecture.md)로 책임과 의존 방향을 정하고 [코드 작성 기준](docs/coding-conventions.md)에서 검증 위치와 테스트 범위를 확인한다.
3. [브랜드 모듈](src/brand/brand.module.ts)을 기본 사례로 삼고 해당 업무의 유사 코드와 테스트를 읽는다. 필요한 행위와 어댑터만 추가한다.
4. 도메인은 Nest·ORM과 분리한다. 다른 업무는 공개 계약으로 호출한다. 외부 통신과 QueryPort 사용은 쓰기 트랜잭션 밖에 둔다.
5. 변경한 규칙의 실패 사례를 추가하고 아래 검증 명령을 실행한다. 규칙을 완화해 실패를 숨기지 않는다.

## 환경 설정

[로컬 실행과 DB 설정](docs/setup.md) · [인증 설정과 관리자 복구](docs/authentication.md) · [미디어 저장소](docs/storage.md) · [공통 API 규약](../../docs/api-conventions.md)

## 데이터베이스

- DB 연결과 트랜잭션 문맥은 app에서 조립한다. [Drizzle 테이블](src/app/schema.ts)과 [마이그레이션](db/migrations/0000_init.sql)을 함께 관리한다. 변경 시 `pnpm nx run backend:db-generate`로 새 SQL을 생성하고 메타데이터와 함께 커밋한다. 적용된 SQL은 수정하지 않는다. 자동 동기화는 끈다.
- public 스키마의 업무 테이블과 컬럼을 추가할 때는 같은 마이그레이션에 한국어 설명을 작성한다. 테이블의 목적과 컬럼별 NULL 의미, 단위, 상태 값, 참조 및 보존 정책을 해당하는 경우 명시한다. 기존 설명은 적용된 SQL을 수정하지 않고 새 마이그레이션에서 변경한다. [영속성 E2E](test/persistence.e2e-spec.ts)가 설명 누락을 검사한다.

## 배포 이미지

- 서버와 마이그레이션 실행기가 사용하는 외부 패키지는 `apps/package.json`과 이 앱의 `dependencies`에 같은 버전 범위로 선언한다. [Dockerfile](./Dockerfile)은 운영 의존성 설치 시 루트 패키지를 제외한다.
- CI에서 검증한 `dist`는 ARM64 이미지에도 그대로 들어간다. 네이티브 의존성은 대상 플랫폼에서 설치하고 빌드 결과에 호스트용 바이너리를 포함하지 않는다.

## 업무별 주의 사항

- 로컬과 운영은 `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`로 앱 DB를 설정한다. 운영 컨테이너는 비밀번호를 `PGPASSWORD_FILE`에서 읽는다. 쓰기와 조회는 같은 PostgreSQL 연결 풀을 사용한다. QueryPort는 진행 중인 트랜잭션에 참여하지 않으므로 Tx에서 호출하지 않는다.
- `pnpm nx run backend:lint-sql`은 Squawk로 `db/migrations/*.sql`을 검사한다. Drizzle 쿼리와 실제 스키마의 호환성은 `pnpm nx e2e backend`로 확인한다.
- [auth](src/auth/auth.module.ts)가 카카오·Apple 신원 검증, 소셜 계정 연결, nonce 소비, PostgreSQL 세션 발급·검증·폐기를 담당한다. 계정 키는 제공자와 검증된 `sub`의 조합이다. 이메일·이름·전화번호로 계정을 연결하지 않는다.
- 최초 가입은 auth의 로그인 Tx에서 조율한다. 같은 계정의 동시 로그인을 직렬화하고 [user](src/user/user.module.ts)의 공개 `UserUseCase.createProfile`을 호출한다. 프로필 생성, 소셜 계정 연결, 최초 가입 동의 기록, 인앱 알림 설정 초기화, nonce 소비와 세션 저장이 모두 성공해야 커밋한다. 신규 회원은 현재 약관 묶음 버전과 두 필수 동의를 검증한다. 동의 시각은 DB에서 기록하며 마케팅 선택의 기본값은 false다. 재로그인에서는 기존 회원 ID를 사용하며 프로필과 `user_consents`의 최초 동의 기록을 유지한다.
- 마이페이지 주체는 유효한 세션의 `user_id`에서 얻는다. 별명·순서가 있는 프로필 사진(최대 5장, 첫 사진이 대표)·관심사·선호 브랜드 저장은 같은 사용자 행을 기준으로 하나의 Tx에서 수행한다. 전체 관심사와 내 관심사는 각각의 QueryPort로 조회한다. 브랜드 검색은 brand 모듈이 담당한다. 프로필 조회는 관심사, 선호 브랜드, 게시글·팔로워·팔로잉 수와 조회자 상태를 단일 SQL로 읽는다. 공개 프로필과 관계 목록에는 사진 키 필드를 포함하지 않는다. 연결 계정은 본인만 조회하며 이메일을 가린다.

- [storage](src/storage/storage.module.ts)는 공용 `ObjectStoragePort`와 R2·S3 어댑터를 제공한다. 입력은 객체 키, 콘텐츠 형식·크기이며 사용자 ID, 프로필 경로, 파일 종류 정책에 의존하지 않는다. 각 업무에서 키를 생성하고 권한을 검증한 뒤 Port를 호출한다. [user](src/user/user.module.ts)가 프로필 사진 업로드 규칙과 키 소유권 검증, 기존 `POST /api/storage/upload-urls` 경로를 담당한다. 사진 키 저장 전 본인 경로와 업로드 존재 여부를 Tx 밖에서 확인한다. 프로필 조회 시에만 GET URL을 서명하고 DB에는 키를 저장한다. 사진 삭제는 사용자 행 잠금 안에서 기존 키 중 새 목록에서 빠진 키를 `storage_object_deletions`에 기록하고 커밋 후 수행한다. 실패한 삭제는 재시도하며 삭제 대상으로 기록한 키는 재사용하지 않는다. 공급자별 설정과 SDK는 infra-external에 둔다. 서명 URL과 스토리지 자격 증명을 로그에 남기지 않는다.

## API 계약

- [운영 상태 점검](docs/setup.md#운영-상태-점검)은 전역 API 접두사와 Swagger에서 제외한다. 경로 변경 시 Compose와 배포 검증, 이전 버전 복구를 함께 확인한다.

- 요청·응답 DTO에 `@ApiProperty`, 컨트롤러에 `@ApiOkResponse` 등을 빠짐없이 붙인다. 이것이 프론트 타입의 원본이다.
- operationId는 메서드 이름이 된다 (`listInterests` → `useListInterests`). 메서드 이름은 레포 전체에서 겹치지 않게 짓는다.
- API를 바꾸면 `pnpm api:generate`를 실행하고 `openapi.json`과 생성물을 같이 커밋한다.
- 공개 API에는 `@ApiOperation`으로 목적과 호출 조건을, DTO에는 `@ApiSchema`와 `@ApiProperty` 계열로 모델 및 필드 의미를 적는다. JSON 요청은 [요청 예시](src/app/http/request-examples.ts)에 operationId별로 등록하거나 컨트롤러에 `@ApiBody` 예시를 선언한다. [Swagger E2E](test/swagger.e2e-spec.ts)에서 설명과 예시 누락을 확인한다.
- API 응답이나 오류 코드를 변경하면 [Swagger 응답 예시](src/app/http/response-examples.ts)의 해당 operationId와 HTTP 상태도 갱신한다. 토큰·서명 URL은 예시 값만 사용한다.
- 로컬 Swagger: `pnpm nx serve backend` 후 `http://localhost:3000/docs`.

## 테스트

- 아키텍처: `pnpm nx test backend --runInBand --testPathPatterns=architecture`로 [의존 방향과 순환](test/architecture/boundaries.spec.ts), [계약과 트랜잭션](test/architecture/contracts.spec.ts)을 확인한다. 기본 백엔드 단위 테스트와 수동 Backend CI에도 포함된다.

- 단위: 파일 옆 `*.spec.ts`. domain·application은 DB 없이, 포트를 가짜로 바꿔 테스트한다. `pnpm nx test backend`
- E2E: `test/*.e2e-spec.ts`. `createApp()`으로 실제 앱을 띄워 HTTP로 검증한다. 로컬 PostgreSQL 테스트 환경을 준비한다. `pnpm nx e2e backend` (캐시 안 함)

## 공통 HTTP 규칙

- 서버가 직접 출력하는 로그는 메시지·분류명·항목명을 한글로 작성한다. HTTP 메서드, 경로, 요청 ID 등 식별 값은 원문을 기록한다.
- 요청마다 서버가 UUID를 발급한다. 응답의 `X-Request-Id`로 HTTP 로그를 찾는다. 요청 로그에는 메서드, 라우트 템플릿, 상태, 완료 여부, 소요 시간만 함께 기록한다.
- 전역 예외 필터는 HTTP 예외 상태와 필드별 검증 메시지를 보존하고 예상 밖 오류는 500으로 처리한다. 업무별 필터도 공용 `replyError`로 `{ error: { code, message, fields? } }`를 반환한다.
- JSON 성공 응답은 [공통 성공 DTO](src/app/http/success-response.ts)를 상속한 고유 이름의 응답 클래스를 Swagger와 반환 타입에 사용한다. 단건은 `class ItemResponse extends ApiResponse(ItemDto) {}`, 목록은 `class ItemsResponse extends OffsetPageResponse(ItemDto) {}` 형태다. 커서 목록은 `CursorPageResponse(ItemDto)`를 사용한다. 페이지 없는 배열은 `ApiResponse([ItemDto])`를 사용한다. 성공 시 error를 생략하고, 204는 빈 본문으로 반환한다.
- [페이지 요청 DTO](src/app/http/pagination.dto.ts)는 변환을 켠 ValidationPipe에서 사용한다. limit은 기본 20, 최대 100이다. 오프셋은 0부터 시작하고 응답에 offset, limit, 전체 건수 total을 담는다. 커서 방식은 첫 요청에서 cursor를 생략하고 응답의 nextCursor를 다음 요청에 전달한다. 조회 구현은 고유 키를 포함한 정렬로 limit + 1개를 읽고, 공용 함수 `cursorPage(rows, limit, cursorFor)`에 전달한다. 다음 행이 있으면 마지막 반환 행의 커서를 내려준다. 마지막 페이지의 nextCursor는 null이다.

공개 브랜드 검색은 `BrandPageResponse`와 커서 방식을, 공개 관심사 마스터 목록은 `InterestPageResponse`와 오프셋 방식을 사용한다. 두 Read Adapter 모두 PostgreSQL에서 표시 순서와 UUID 순으로 페이지를 조회한다. 관심사는 빈 페이지에서도 같은 SQL 스냅샷의 전체 건수를 반환한다.

업무 오류 코드는 메시지와 독립된 고정 식별자다. HTTP 경계에서 오류가 발생한 원인별로 code를 정하고 message는 문자열로 반환한다. 요청 검증은 전역 ValidationPipe에서 수행하며 error.fields는 필드 경로별 메시지 배열이다.

## 백엔드 실행 모듈

운영에서는 `backend:build-user-api`와 `backend:build-admin-api`를 독립적으로 빌드하고 배포한다. 두 서비스 모두 `/api` 아래에 등록하며 통합 앱에서는 HTTP 메서드와 경로 조합을 중복하지 않는다. 공통 상태 확인 경로와 PostgreSQL 스키마를 공유한다. 로컬 통합 실행과 OpenAPI 생성에는 기존 AppModule을 사용한다. 경로 변경 시 두 실행 모듈과 통합 계약의 일치 여부를 `api-boundaries.e2e-spec.ts`에서 검증한다.

### 관리자 회원 조회

[관리자 회원 조회](../../docs/requirements/admin/user-query.md)는 AdminUserQueryModule을 관리자와 통합 앱에만 연결한다. 최초 가입 동의 시각을 기준으로 조회하고 기록이 없으면 마지막으로 정렬한다. 목록은 이메일을 읽지 않고 상세는 기존 maskEmail을 적용한다. apps/에서 `ADMIN_USER_LOAD=1 pnpm nx e2e backend --testPathPatterns=admin-user-query --outputStyle=static`으로 회원 10만 명의 목록·검색·상세 실행 계획과 응답 시간을 측정한다.

### 상품 카탈로그

`product-category`와 `product` 등록은 admin-api와 통합 OpenAPI에만 연결한다. 상품 등록 및 하위 분류 추가는 대상과 조상을 ID 순으로 잠근 뒤 전체 경로의 활성 여부와 각각 하위 분류 및 기존 상품 유무를 다시 조회한다. 상품은 활성 최하위 분류에 속하며 옵션과 이미지를 하나 이상 포함한다. 저장소 조회는 트랜잭션 전에 수행하고 세 테이블에는 함께 기록한다.

[관리자 상품 분류 관리](../../docs/requirements/admin/product-category-management.md)는 수정 본문과 삭제 쿼리의 version을 검사한다. 상위 노출을 변경할 때 자식과 상품을 갱신하지 않는다. 삭제는 비활성 상태에서 자식과 상품이 모두 없을 때만 허용한다. apps/에서 `CATEGORY_LOAD=1 pnpm nx e2e backend --testPathPatterns=category-management --outputStyle=static`으로 분류 1만 건과 상품 10만 건을 검증한다.

관리자 상품 조회는 [관리자 조회 설계](../../docs/superpowers/specs/2026-12-18-admin-product-query-design.md)에 따라 모든 상태와 비활성 분류·옵션을 포함한다. 회원 상품 조회의 공개 조건을 유지하고 관리자 상세의 선택 가능 여부와 대조한다. 10만 건 성능 검증은 apps/에서 `ADMIN_PRODUCT_LOAD=1 pnpm nx e2e backend --testPathPatterns=product.e2e-spec --outputStyle=static`으로 실행한다.

[관리자 상품 편집](../../docs/requirements/admin/product-management.md)은 상세의 version을 비교하고 상품·옵션·사진을 한 트랜잭션에서 변경한다. 옵션이나 사진만 변경해도 버전을 교체한다. 게시글 발행과 같은 순서로 참조를 잠그고 이전 옵션 ID와 발행한 태그를 보존한다. 위 10만 건 성능 검사에는 최대 옵션·사진 저장 및 동시 편집이 포함된다.

### 관리자 인증

`admin`은 계정 상태와 연속 실패 횟수를 관리한다. `admin-auth`는 세션, 로그인 이력, 계정 관리 시나리오를 담당한다. 두 모듈은 관리자 API와 로컬 통합 API에만 연결한다. 관리자 컨트롤러는 `@AdminEndpoint('리소스명')` 형식으로 선언하고 전역 AdminGuard로 보호한다. 비밀번호 검증 후 계정 행을 잠그고 상태와 해시를 재확인한다. 로그인 실패는 트랜잭션이 커밋된 뒤 오류 응답으로 변환한다. 초기 계정 생성과 전원 잠금 해제는 [관리자 CLI](docs/authentication.md#관리자-로그인과-계정-복구)를 사용한다.

### 게시글 미디어

`post-media`는 user-api와 통합 모듈에서 사용한다. 사용자에게는 임시 경로에 대한 PUT만 서명한다. 서버에서 검증한 바이트를 최종 경로에 저장하고 조건부 갱신으로 READY를 확정한다. 외부 저장소 호출 및 FFmpeg 검증은 DB 트랜잭션 밖에서 수행한다. 게시글 연결 시 본인 소유의 만료 전 READY 행만 같은 트랜잭션에서 ATTACHED로 바꾼다.

### 게시글 생성과 상세 조회

[post](src/post/post.module.ts)는 user-api와 통합 API에만 연결한다. 새 게시글의 `topicIds`는 관심사 마스터에서 중복 없이 1개 이상 선택한다. PostTx에서 미디어를 ID 순으로 잠그고 상품 스냅샷 조회, 게시글과 주제·첨부·태그 저장, READY에서 ATTACHED로의 전환을 함께 처리한다. 등록 상품은 옵션 ID를 참조하고 직접 입력한 상품은 마스터를 생성하지 않는다. 첨부와 태그 노출 순서는 요청 배열 순서다.

- 사진 위치는 태그당 한 곳까지다. 요청의 업로드 ID를 같은 글의 첨부 ID로 변환해 `post_product_tags`에 저장한다. 위치와 무관하게 중복 상품을 검사한다. 미디어의 소속·유형과 위치 참조는 무결성 감사에도 포함한다.
- [게시글 삭제](../../docs/requirements/post-deletion.md)는 작성자 확인과 본문 제거, 파일 삭제 예약을 같은 트랜잭션으로 처리한다. 새 반응은 공개 글만 공유 잠금하고 삭제는 게시글을 배타 잠금한다. 북마크는 삭제 상태를 유지한다.
- [목록 조회](../../docs/requirements/post-list.md)는 홈·주제·회원·브랜드·[팔로잉](../../docs/requirements/following-posts.md)에서 작성순, 본인 북마크에서 저장순을 사용한다. 커서에 조회 범위와 마이크로초를 보존한다. 대량 데이터 검증은 별도 PostgreSQL 컨테이너에서 `POST_LIST_LOAD=1`로 실행한다.
- [상세 조회](../../docs/requirements/post-detail.md)는 세션에서 조회자를 결정하고 한 SQL에서 컬렉션별로 독립 집계한다. 검증된 ATTACHED 파일만 5분간 서명한다. 임시 파일·내부 키 필드·북마크 수는 응답에 노출하지 않는다.

## 회원 인앱 알림

[인앱 알림](../../docs/requirements/user/notification.md)은 수신자별 설정과 읽음 상태를 관리한다. 가입 시 설정을 한 번 생성하고 재로그인 시 유지한다. 원본 활동의 쓰기 트랜잭션에서 알림 모듈의 공개 계약을 호출한다. 좋아요·팔로우는 실제로 추가하거나 제거한 경우에만 알림을 변경한다.

## Slack 운영 알림

[설정과 전송 정책](docs/setup.md#slack-운영-알림)을 따른다. 요청 본문, 인증 정보, 개인 정보를 로그에 남기지 않는다. Slack 전송 실패는 전역 Logger로 다시 보내지 않는다.

## 참조 무결성

[ADR 0004](../../docs/adr/0004-referential-integrity.md)를 따른다. 참조 변경 시 쓰기 트랜잭션, 역참조 삭제 검사, 감사 목록과 E2E를 같이 수정한다. DB 접속 정보를 명시한 뒤 apps에서 `pnpm nx run backend:db-audit`로 검사한다.
