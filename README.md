# cosmetic

Nx + pnpm 모노레포. 구조와 결정 배경은 [docs/adr/0001-repo-structure.md](docs/adr/0001-repo-structure.md), 작업 규칙은 [AGENTS.md](AGENTS.md)를 본다.

공유 패키지는 `apps/shared/`에 둔다. 웹 앱은 [API 클라이언트](apps/shared/api-client/README.md)를 사용하고, WebView와 모바일 앱은 [브리지 메시지 규격](apps/shared/native-bridge/README.md)을 공유한다. 워크스페이스 명령은 저장소 루트에서 실행한다.

## 시작하기

```sh
nvm use            # Node 24
corepack enable    # pnpm (package.json의 packageManager 버전)
pnpm install
```

## 실행

| 명령                    | 내용                                                                   |
| ----------------------- | ---------------------------------------------------------------------- |
| `pnpm nx serve backend` | API 서버 http://localhost:3000/api, Swagger http://localhost:3000/docs |
| `pnpm nx dev user`      | 사용자 웹 http://localhost:4200                                        |
| `pnpm nx dev admin`     | 운영자 웹 http://localhost:4300                                        |
| `pnpm nx start mobile`  | Expo 개발 서버 (WebView가 user 웹을 연다)                              |

## 백엔드 실행

로컬은 [환경 변수 예시](apps/backend/.env.example)를 참고해 `apps/backend/.env.local`에, 운영은 `BACKEND_ENV`에 앱 계정의 `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 설정한다. 로컬에서 Docker의 PostgreSQL에 접속할 때는 `PGHOST=127.0.0.1`과 호스트에 공개된 포트를 사용한다. `/api/ready`와 `/api/test`는 업무 API와 같은 Drizzle 연결 풀에서 DB 상태를 확인한다.

### PostgreSQL 17 마이그레이션

빈 DB에서는 [첫 마이그레이션](apps/backend/db/migrations/0000_init.sql)이 테이블과 시드를 만든다. 이후에는 Drizzle의 적용 이력에 따라 미적용 SQL만 실행한다. 기존 수동 초기화 DB는 스키마와 이력을 먼저 대조한다. 이력이 없는 기존 테이블에 초기 SQL을 재실행하지 않는다.

[두 번째 마이그레이션](apps/backend/db/migrations/0001_rename_consents_storage_deletions_remove_samples.sql)은 `signup_consents`를 `user_consents`로, `retired_profile_photos`를 `storage_object_deletions`로 변경하고 빈 `samples` 테이블을 제거한다. 샘플 행이 남아 있으면 마이그레이션이 중단된다. 배포 전에 보관이 필요한 데이터를 백업하고 샘플 행을 정리한다. 서버 교체 및 롤백 중에도 이전 버전이 동의와 삭제 기록을 읽고 쓸 수 있도록 기존 이름의 뷰를 유지한다. 샘플 API는 마이그레이션부터 사용할 수 없다.

[업무 테이블과 컬럼 설명](apps/backend/db/migrations/0008_schema_comments.sql)은 DB에 접속하지 않고도 읽을 수 있다. 이후 설명 변경은 후속 마이그레이션에 기록한다. 적용된 DB에서는 psql의 `\dt+ public.*`로 테이블 설명을 확인하고, `\d+ public.post_product_tags`처럼 테이블을 지정해 컬럼별 의미와 NULL 처리 기준을 확인한다. 새 테이블과 컬럼을 추가할 때는 같은 마이그레이션에 `COMMENT ON TABLE`과 `COMMENT ON COLUMN`을 포함한다.

로컬 수동 실행 시 저장소 루트에서 마이그레이션 전용 환경에만 스키마 소유자(맥북은 `cosmetic_adm`)의 `MIGRATION_DATABASE_URL`을 설정한다. 앱 계정 `cosmetic_svc`에는 DDL 권한을 부여하지 않는다. Backend CD와 `connect-backend.sh`는 이미지 교체 전에 자동 적용한다. WAS 자체를 재시작할 때는 실행하지 않는다.

```sh
pnpm nx run backend:db-check
pnpm nx run backend:lint-sql
pnpm nx run backend:db-migrate
unset MIGRATION_DATABASE_URL
pnpm nx serve backend
```

스키마를 변경할 때는 `apps/backend/src/app/schema.ts`를 수정하고 `pnpm nx run backend:db-generate --name=add_column`으로 다음 SQL을 생성한다. 잠금 시간 제한과 시드 변경을 검토한 뒤 SQL과 meta를 함께 커밋한다. Drizzle이 트랜잭션을 관리하므로 SQL에 별도 BEGIN/COMMIT을 추가하지 않는다.

### 공통 API 응답

기능별 요구사항과 용어는 [문서 안내](docs/README.md), 공통 인증·오류 처리 정책은 [공통 규칙](docs/conventions.md)에서 확인한다.

[통합 OpenAPI 명세](apps/backend/openapi.json)에는 사용자와 관리자 API가 모두 들어 있다. 로컬 [Swagger UI](http://localhost:3000/docs)에서 API를 펼쳐 호출 조건과 **Request body**의 시나리오별 예시를 확인한다. 예시의 ID와 업로드 키는 실제 응답 값으로 교체한다. 실행 중인 모듈의 명세는 [Swagger JSON](http://localhost:3000/docs-json)에서 확인한다.

**Responses**에서 상태 코드를 확인한다. 예시가 여러 개인 상태에서는 **Examples**에서 업무 오류 코드나 필드명을 선택하면 해당 JSON 본문을 볼 수 있다. 204 응답은 설명에 본문 없음을 표시한다.

| HTTP 응답                 | JSON 본문                                    |
| ------------------------- | -------------------------------------------- |
| 200·201 일반 조회 및 생성 | `{ data: 결과 }`                             |
| 200 페이지 조회           | `{ data: 항목배열, pagination: 페이지정보 }` |
| 204                       | 빈 본문                                      |
| 4xx·5xx                   | `{ error: { code, message, fields? } }`      |

공개 응답 타입은 일반 응답 `ApiResponse<T>`, 관심사 목록의 `OffsetPageResponse<T>`, 브랜드 검색의 `CursorPageResponse<T>`다. 성공 시 결과는 `data`에서 읽는다. 실패 시 HTTP 상태와 `error.code`로 분기하고, 문자열 `error.message`를 표시한다. 필드에 연결되는 검증 오류에는 `fields`가 추가된다. 키는 요청 필드 경로이고 값은 해당 필드의 오류 메시지 배열이다.

예를 들어 잘못된 경로 ID는 HTTP 400과 다음 본문을 반환한다.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "입력값을 확인하세요.",
    "fields": { "id": ["올바른 UUID가 필요합니다."] }
  }
}
```

| HTTP 상태 | 대표 업무 코드                                                                              |
| --------- | ------------------------------------------------------------------------------------------- |
| 400       | `VALIDATION_FAILED`, `BRAND_CURSOR_INVALID`, `PROFILE_INVALID`, `PROFILE_PHOTO_KEY_INVALID` |
| 401       | `USER_UNAUTHORIZED`, `ADMIN_UNAUTHORIZED`, `SOCIAL_CREDENTIAL_INVALID`                      |
| 404       | `BRAND_NOT_FOUND`, `INTEREST_NOT_FOUND`, `PROFILE_NOT_FOUND`, `SAMPLE_NOT_FOUND`            |
| 409       | `BRAND_NAME_CONFLICT`, `BRAND_IN_USE`, `INTEREST_NAME_CONFLICT`, `INTEREST_IN_USE`          |
| 500       | `INTERNAL_ERROR`                                                                            |
| 503       | `DATABASE_UNAVAILABLE`, `STORAGE_UNAVAILABLE`, `SOCIAL_LOGIN_UNAVAILABLE`                   |

생성 클라이언트는 HTTP 실패 시 `ApiError`를 던진다. React Query에서 상태는 `error.status`, 업무 코드는 `error.body.error.code`, 요청 ID는 `X-Request-Id` 헤더에서 읽은 `error.requestId`로 확인한다.

### CQRS 예제

브랜드 등록과 검색은 [brand 모듈](apps/backend/src/brand/brand.module.ts)에서 쓰기와 조회를 분리한다. 쓰기와 조회는 하나의 PostgreSQL 연결 풀과 Drizzle 인스턴스를 공유한다. SQL 변경 시 `pnpm nx run backend:lint-sql`로 Squawk 검사를 실행한 뒤 `pnpm nx e2e backend`로 빈 PostgreSQL에 마이그레이션을 적용해 검증한다. [업무 모듈 작성 규칙](apps/backend/AGENTS.md)

### 카카오·Apple 소셜 로그인

서버에 `KAKAO_CLIENT_ID`(카카오 OIDC를 활성화한 앱의 ID 토큰 aud), `APPLE_CLIENT_ID`(Apple 클라이언트의 Bundle ID 또는 Services ID)을 설정한다. 각 제공자는 설정한 audience 하나를 허용한다.

로그인 API 경로는 `POST /api/users/social-login`이다. [auth](apps/backend/src/auth/auth.module.ts)가 외부 신원과 PostgreSQL 세션을 관리하고, [user](apps/backend/src/user/user.module.ts)는 회원 프로필을 생성·조회·수정한다. 최초 가입에서 프로필 생성, 소셜 계정 연결, 최초 가입 동의 기록, nonce 소비는 하나의 DB 트랜잭션에 참여한다. 세션 저장에 실패하면 모두 롤백된다.

1. 클라이언트는 로그인마다 안전한 난수 32바이트를 생성해 base64url 패딩 없이 또는 hex로 인코딩한다. 이 문자열이 `rawNonce`다. 문자열의 SHA-256 해시를 소문자 hex로 변환해 제공자의 로그인 요청에 `nonce`로 전달한다.
2. 발급 후 10분 이내에 `POST /api/users/social-login`으로 `provider`(`kakao` 또는 `apple`), `idToken`, `rawNonce`를 JSON으로 보낸다. 카카오는 선택 필드 `kakaoAccessToken`을 함께 보내면 동의한 이름·전화번호·이메일·프로필 이미지를 UserInfo에서 읽는다. Apple 최초 동의 시 받은 표시 이름은 `appleName`으로 전달한다.
3. 최초 가입 시 제공된 프로필을 저장하고 없는 항목은 `null`로 둔다. 같은 제공자와 계정 ID로 로그인하면 기존 프로필을 보존한다. Apple 표시 이름과 이메일은 계정 식별이나 본인 확인에 쓰지 않는다.
4. 성공 시 HTTP 200과 `{ data: { userId, expiresIn } }`을 반환한다. 서버는 3,600초간 유효한 `cosmetic_session` 쿠키를 Set-Cookie로 발급한다. 입력 오류는 400, 인증 실패·nonce 재사용은 401, 설정 누락·인증 서비스 장애는 503이다. 재로그인할 때 새 nonce로 시작한다. 카카오 ID 토큰의 발급 시각이 서버보다 최대 5초 앞서는 경우를 허용한다. 토큰 만료 시각과 발급 후 10분 제한은 그대로 적용한다.

[서비스 세션 설계 결정](docs/adr/0003-user-sessions.md)에 따라 웹과 WebView는 쿠키 저장소를 쓰며 API 호출에 `credentials: 'include'`를 사용한다. 로그인·로그아웃·프로필 PUT·사진 업로드 URL 발급에는 `X-CSRF-Protection: 1` 헤더가 필요하다. 공용 API 클라이언트가 자동으로 설정한다. Swagger UI에서는 같은 브라우저로 로그인한 후 보호 API를 호출한다.

운영 배포는 HTTPS의 동일 사이트(예: 웹과 API가 같은 도메인의 서브도메인)를 사용한다. 쿠키는 호스트 전용, HttpOnly, SameSite=Lax이며 운영 환경에서 Secure를 적용한다. 서로 다른 Origin이라면 `WEB_ORIGINS`에 신뢰하는 웹 Origin을 쉼표로 나열한다. WebView는 그 웹 URL을 로드한다. 개발 기본값은 localhost의 4200·4300 포트다.

`POST /api/users/logout`은 현재 쿠키의 세션을 DB에서 삭제하고 쿠키를 만료시킨 뒤 204를 반환한다. 만료되거나 폐기된 세션으로 조회하면 401이다. 다른 기기의 세션은 유지된다.

최초 가입 요청에는 아래 `signupConsent`를 포함한다. 클라이언트는 사용자가 확인한 약관 묶음의 버전을 보낸다. 초기 버전은 `v1`이며 이용약관, 개인정보 수집·이용 안내 또는 마케팅 동의 문구를 바꾸면 묶음 버전을 갱신한다.

```json
{
  "signupConsent": {
    "policyVersion": "v1",
    "termsAccepted": true,
    "privacyAccepted": true,
    "marketingOptIn": false
  }
}
```

가입 여부를 모르면 동의 없이 먼저 로그인할 수 있다. 신규 계정에서 동의 객체가 없거나 필수 항목을 거절하거나 버전이 다르면 HTTP 400 `SIGNUP_CONSENT_REQUIRED`와 필드별 오류를 반환한다. 필수 입력의 타입·형식 오류는 `VALIDATION_FAILED`다. 가입이 롤백되므로 유효기간 안에서는 동의를 받아 같은 인증 정보로 재시도할 수 있다. 마케팅 수신을 생략하면 false로 저장한다. 회원별 최초 동의 시각은 DB에서 기록한다. 이후 로그인에서는 동의 객체를 생략하며 기존 선택과 동의 시각을 보존한다.

`pnpm nx e2e backend`는 Docker에서 별도 PostgreSQL을 띄우고 테스트용 RSA 키와 모의 제공자 응답으로 인증을 검증한다.

### 사용자 웹과 앱의 카카오 로그인

[백엔드 환경 변수](apps/backend/.env.example)에 `KAKAO_CLIENT_ID`(REST API 키), `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI`를 설정한다. 카카오 개발자 콘솔에서 OIDC를 활성화하고 사용자 웹의 `/callback` 주소를 리다이렉트 URI로 똑같이 등록한다. 로컬 예시는 `http://localhost:4200/callback`이며 운영에서는 HTTPS를 사용한다. [사용자 웹 환경 변수](apps/web/user/.env.example)에는 `API_ORIGIN`만 설정한다.

기존 배포를 전환할 때는 현재 카카오 설정 세 값을 그대로 백엔드의 `BACKEND_ENV`에 반영하고 백엔드부터 배포한다. 웹 배포와 로그인 확인 후 이전 웹 배포로 롤백할 필요가 없어지면 웹의 카카오 설정을 정리한다.

Next.js가 로그인 폼의 `POST /auth/kakao`와 `GET /callback`을 각각 NestJS의 `/api/auth/kakao`와 `/api/auth/kakao/callback`으로 프록시한다. 두 경로는 브라우저 리다이렉트 전용으로 JSON API 명세에서 제외한다. 백엔드가 폼의 Origin과 가입 동의를 확인하고, 콜백에서 state와 유효 시간을 검증한 뒤 인가 코드를 교환해 기존 로그인 유스케이스를 호출한다. 서비스가 신규 계정으로 응답하면 필수·선택 동의를 표시하고 새 로그인 요청으로 가입을 완료한다. 브라우저와 WebView는 같은 Origin의 `/api`로 내 프로필을 조회하거나 로그아웃한다.

로컬 Android 에뮬레이터가 호스트의 루프백 주소를 사용할 때는 실제 웹 포트를 `adb reverse tcp:4200 tcp:4200`처럼 연결한다. Expo Go에서 Metro도 루프백으로 접근한다면 8081 포트도 연결한다. iOS는 Metro 실행 후 `pnpm nx run mobile:open-ios`로 프로젝트를 연다. `EXPO_PUBLIC_WEB_URL`과 등록한 콜백은 같은 호스트·포트를 사용해야 한다.

### 마이페이지 프로필과 관심사·선호 브랜드

마이페이지 진입 시 `GET /api/users/me/profile`에 세션 쿠키를 보내면 응답의 `data`에서 `{ nickname, profileImageUrl, profileImageUrls, profileImageObjectKeys, interests, preferredBrands }`를 한 번에 받는다. 미설정 별명과 이미지는 `null`이며, 가입 시 받은 대표 이미지가 있으면 그 URL을 반환한다. 선택한 관심사가 없으면 `interests`는 빈 배열이다. 항목 형식과 순서는 내 관심사 목록과 같다.

| API                           | 인증      | 응답                                                                                                       |
| ----------------------------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /api/interests`          | 공개      | 관심사 마스터를 표시 순서, UUID 순으로 페이지 조회한다.                                                    |
| `PUT /api/users/me/profile`   | 세션 쿠키 | 별명, 프로필 사진 목록, 관심사와 선호 브랜드를 한 번에 교체하고 204를 반환한다.                            |
| `GET /api/users/me/interests` | 세션 쿠키 | 응답의 `data`에 본인이 선택한 관심사를 표시 순서, UUID 순의 배열로 반환한다. 최초 저장 전에는 빈 배열이다. |

관심사 목록은 `GET /api/interests?offset=0&limit=20`으로 조회한다. 응답은 `{ data: [{ id, name, sortOrder }], pagination: { offset, limit, total } }`이다. offset의 기본값은 0이고, 다음 요청에서는 offset에 limit을 더한다. 마지막 항목을 지나면 data는 빈 배열이며 total은 전체 건수다.

PUT 요청 예시:

```json
{
  "nickname": "오늘의립",
  "profileImageObjectKeys": [
    "users/11111111-1111-4111-8111-111111111111/profile/22222222-2222-4222-8222-222222222222.jpg"
  ],
  "interestIds": ["8344d1e2-4716-4ee1-a371-000000000001"],
  "preferredBrandIds": ["4d40a9fa-8833-4f30-ba31-000000000001"]
}
```

R2 사진은 업로드 PUT 성공 후 발급받았던 `objectKey`를 `profileImageObjectKeys`에 순서대로 최대 5개 보낸다. 서버는 본인 소유 경로의 키인지 확인한 뒤 저장소에 실제 객체가 있는지 확인한다. 중복·타 사용자·없는 키는 400이며 기존 프로필은 유지된다. 빈 배열은 사진 선택을 모두 해제한다. 변경이 커밋되면 새 목록에서 빠진 비공개 키만 저장소에서 삭제한다. 순서 변경은 객체를 유지하며, 외부 이미지 URL에는 삭제 요청을 보내지 않는다. 204는 프로필 저장 완료를 의미한다. 일시적인 스토리지 장애가 있으면 서버가 삭제를 재시도한다. 삭제한 키로 다시 등록하려면 새 키를 발급받아 업로드한다. DB에는 키만 저장한다. 내 프로필 GET은 키 배열과 5분 유효한 GET URL 목록(`profileImageUrls`)을 같은 순서로 반환한다. `profileImageUrl`은 그 첫 URL이며, 만료되면 프로필을 다시 조회한다.

기존 클라이언트의 `profileImageUrls`에는 HTTP(S) URL을 최대 5개 보낸다. 전달한 순서대로 사진 목록을 교체하고 첫 사진을 대표 이미지로 사용한다. 빈 배열을 보내면 모든 사진을 지운다. GET은 같은 순서의 `profileImageUrls`와 첫 URL인 `profileImageUrl`을 반환한다. 사진이 없으면 각각 `[]`와 `null`이다. 기존 클라이언트는 단일 `profileImageUrl`로 대표 사진만 바꿀 수 있으며 추가 사진은 유지된다. 세 사진 입력 필드 중 하나만 보내야 한다. 가입 시 받은 기존 대표 사진도 목록의 첫 항목이 된다.

별명은 한글·영문·숫자 2~12자다. 영문 대소문자는 입력한 그대로 표시하되 중복 검사에서는 구분하지 않는다. 본인 별명은 그대로 저장하거나 대소문자만 변경할 수 있다. 다른 회원이 사용 중인 별명이면 409 `PROFILE_NICKNAME_TAKEN`과 `error.fields.nickname`을 반환하며 기존 프로필은 유지된다.

기존 DB에 고유 인덱스를 적용하기 전에 아래 쿼리로 중복 그룹 수를 확인한다. 중복이 있으면 데이터를 임의 변경하지 않고 배포 전에 별명을 조정한다.

```sql
SELECT count(*) FROM (
  SELECT lower(nickname COLLATE "C") FROM users WHERE nickname IS NOT NULL
  GROUP BY 1 HAVING count(*) > 1
) AS duplicates;
```

관심사는 목록에 존재하는 UUID를 중복 없이 1개 이상 보낸다. 별명, 이미지, 관심사는 필수이고 잘못된 요청은 400과 함께 전체 변경을 롤백한다. 사용자가 선택한 마스터를 관리자가 삭제하려 하면 409를 반환한다.

### 선호 브랜드 마스터

공개 API `GET /api/brands?query=피치`는 브랜드 이름의 일부로 검색한다. 검색은 영문 대소문자를 구분하지 않는다. 검색어를 생략하면 모든 브랜드가 검색 대상이다. 응답은 `{ data: [{ id, name, sortOrder }], pagination: { nextCursor } }`이며 표시 순서와 UUID 순으로 정렬한다. 첫 요청은 cursor를 생략하고, 다음 요청은 같은 검색어와 직전 응답의 nextCursor를 cursor에 전달한다. 검색어를 변경하면 첫 페이지부터 조회한다. 마지막 페이지에서는 nextCursor가 null이다. 두 목록 모두 limit의 기본값은 20이며 1~100을 허용한다.

프로필 PUT에서 `preferredBrandIds`를 보내면 본인의 선호 브랜드 전체를 교체한다. 생략하면 기존 선택을 유지하며, 빈 배열을 보내면 모두 해제한다. 중복되거나 존재하지 않는 ID가 있으면 프로필 변경 전체를 취소한다. 프로필 GET의 `preferredBrands`는 같은 형식과 정렬 순서를 따르며 미선택 시 빈 배열이다.

관리자는 관리자 세션과 CSRF 헤더로 `POST /api/admin/brands`에서 생성하고 `PATCH /api/admin/brands/{id}`에서 이름이나 표시 순서를 수정한다. `DELETE /api/admin/brands/{id}`는 성공하면 204, 사용자가 선택 중이거나 상품이 등록되어 있으면 409를 반환한다. 시안의 브랜드 16개가 초기 등록된다.

### 프로필 사진의 비공개 업로드

프로필 사진의 허용 형식·크기, 사용자별 키 생성·소유권 검증은 `user` 모듈에서 담당한다. `storage` 모듈은 업무별 경로를 해석하지 않고 공용 `ObjectStoragePort`로 PUT·GET 서명, 존재 확인, 삭제를 제공한다.

로그인한 사용자는 `POST /api/storage/upload-urls`에 세션 쿠키와 `{"contentType":"image/png","contentLength":12345}`를 보낸다. 프로필 사진은 JPEG, PNG, WebP를 지원하며 파일당 최대 10 MiB다. 응답의 `data`에는 사용자별 무작위 `objectKey`, 5분간 유효한 `uploadUrl`, `expiresInSeconds`가 있다.

브라우저에서는 실제 파일의 `type`과 `size`로 URL을 발급받고, 아래처럼 파일 본문을 그대로 PUT한다. 브라우저가 파일 크기로 Content-Length를 설정한다. 서명 URL에는 세션 쿠키를 보내지 않는다.

```ts
const uploaded = await fetch(uploadUrl, {
  method: 'PUT',
  headers: { 'Content-Type': file.type },
  body: file,
});
if (!uploaded.ok) throw new Error('사진 업로드 실패');
```

서버는 Content-Type과 Content-Length를 함께 서명한다. 이는 파일 내용 검사와는 별개다. 업로드 URL은 만료 전까지 재사용할 수 있으므로 로그나 프로필 사진 URL 필드에 저장하지 않는다. 응답의 객체 키를 프로필 PUT에 저장하고, 실제 표시에는 내 프로필 GET에서 받은 조회용 URL을 사용한다.

- 기본 공급자는 R2다. 서버에 `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`를 설정한다. 해당 버킷에만 Object Read & Write 권한을 부여한 R2 자격 증명을 사용한다.
- AWS S3를 사용하려면 `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `AWS_REGION`을 설정한다. AWS SDK 기본 자격 증명 체인을 사용하며 배포 역할에는 대상 버킷의 `users/*/profile/*` 경로에 대한 `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` 권한을 부여한다.
- R2에서는 공개 개발 URL과 공개 사용자 도메인을 연결하지 않는다. S3에서는 Block Public Access를 유지한다. 브라우저 직접 업로드와 조회를 위해 버킷 CORS에 사용자 웹의 실제 Origin(로컬은 `http://localhost:4200`), `PUT`·`GET` 메서드와 `Content-Type` 헤더를 허용한다. [Cloudflare 서명 URL 가이드](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)를 참고한다.

### 게시글 미디어 업로드

`user-api`에서 파일별로 다음 순서를 따른다. 두 POST에는 사용자 세션 쿠키와 `X-CSRF-Protection: 1`이 필요하다. 사용하려는 웹 출처에서 스토리지로 PUT할 수 있도록 버킷 CORS 설정을 확인한다.

1. `POST /api/posts/media/upload-urls`에 `{"contentType":"video/mp4","contentLength":120000}`처럼 실제 형식과 바이트 수를 보낸다. 정지 사진은 JPEG·PNG·WebP(최대 10 MiB), 영상은 MP4·MOV(`video/quicktime`, 최대 50 MiB, 10초 이하)를 지원한다.
2. 응답의 `data.uploadUrl`에 300초 안에 같은 Content-Type과 파일 본문을 직접 PUT한다. 서비스 쿠키는 전송하지 않는다. 응답의 `objectKey`는 임시 경로이며 게시글에는 `uploadId`를 사용한다.
3. PUT 성공 후 `POST /api/posts/media/{uploadId}/complete`를 본문 없이 호출한다. 서버가 실제 형식·크기·해상도·재생 시간을 검사한다. 검증한 바이트를 별도 키에 저장하며 영상은 JPEG 썸네일도 만든다. 성공 시 `data`에 `uploadId`, `mediaType`, `status`(READY), `fileSize`, `width`, `height`, `durationMs`(사진은 null)를 반환한다. 완료 요청은 재시도할 수 있다.

다른 사용자 소유이거나 없는 ID는 404, PUT 미완료·만료·연결 완료는 409, 검증 실패는 400이다. 파일 검증에 실패하면 새 URL을 요청한다. 저장소 장애 또는 처리량 초과로 503을 받으면 잠시 후 재시도한다. 서버는 한 프로세스에서 최대 2건을 동시에 검증하며 사진은 5천만, 영상은 1천만 화소까지 받는다.

발급 24시간 후 미사용 파일은 만료된다. 서버는 매분 최대 25건씩 임시 파일과 만료된 결과를 삭제하며 실패 시 재시도한다. 게시글에 연결된 ATTACHED 원본과 썸네일은 유지한다.

로컬 실행과 백엔드 E2E에는 `ffmpeg`, `ffprobe`가 PATH에 있어야 한다. Docker의 user-api 이미지에는 두 도구가 포함된다. 로컬 테스트는 별도 HTTP 저장소를 사용하며 실제 R2 계정이 필요 없다.

### 게시글 생성

사용자 세션 쿠키와 `X-CSRF-Protection: 1` 헤더로 `POST /api/posts`를 호출한다. 본인의 READY 사진과 영상을 1~10개 섞어서 첨부할 수 있다. 배열 첫 항목이 대표이고 본문은 선택이며 최대 2,000자다.

```json
{
  "mediaUploadIds": ["11111111-1111-4111-8111-111111111111"],
  "content": "오늘 사용한 제품",
  "productTags": [
    { "productVariantId": "22222222-2222-4222-8222-222222222222" },
    {
      "brandName": "직접 입력한 브랜드",
      "productName": "크림",
      "variantName": "50ml"
    }
  ]
}
```

상품은 최대 20개까지 선택하고 생략할 수 있다. 등록 상품은 활성 옵션 ID만 보낸다. 직접 입력은 브랜드명과 상품명이 필수이고 옵션명은 선택이다. 작성 시점의 명칭을 저장하며 상품 마스터를 변경하지 않는다. 성공하면 201과 `data.id`, `data.createdAt`을 반환하고 첨부한 파일은 재사용할 수 없다.

### 관리자 로그인과 계정 복구

관리자와 일반 사용자의 세션은 독립적이다. 모든 관리자가 같은 권한을 가지며 공개 회원가입은 없다. Node.js 24.7 이상에서 실행한다. 로컬 전용 PostgreSQL에 마이그레이션을 적용하고, 같은 DB의 PG 환경 변수를 설정한 뒤 다음 명령을 실행한다.

```bash
pnpm nx run backend:build-admin-api
pnpm admin:create operator "운영자"
```

명령이 한 번 출력하는 임시 비밀번호를 안전하게 전달한다. 로그인 직후 새 비밀번호(10~128자)로 변경하고 다시 로그인한다. 운영 컨테이너 안에서는 `node apps/backend/dist/main.js admin:create operator "운영자"`를 사용한다. API 전환 시 관리자 웹과 세션 인증을 함께 적용한다.

- `POST /api/admin/auth/login`은 loginId와 password를 받아 HttpOnly 쿠키 `cosmetic_admin_session`을 발급한다. 모든 관리자 쓰기 요청은 `X-CSRF-Protection: 1`을 보낸다. 운영에서는 HTTPS가 필요하다.
- 임시 비밀번호로는 내 정보 조회, 비밀번호 변경, 로그아웃만 가능하다. `PATCH /api/admin/auth/password`에 currentPassword와 newPassword를 전송한다. 변경 시 모든 세션이 폐기된다.
- 5회 연속 실패하면 LOCKED 상태로 전환하고 모든 세션을 폐기한다. 비밀번호 초기화는 잠금과 정지 상태를 유지한다. 자동 해제 작업은 없다. 다른 관리자가 관리자 웹 또는 `POST /api/admin/admins/{id}/unlock`으로 해제한다. 전원 잠금 시 DB 접근 권한이 있는 운영자가 `pnpm admin:unlock operator`를 실행한다. DISABLED 계정은 별도 활성화가 필요하다.
- `/api/admin/admins`에서 계정 생성·조회·수정, 정지·활성화, 타인 비밀번호 초기화와 이력 조회를 제공한다. 본인 정지, 본인 잠금 해제와 본인 임시 비밀번호 발급은 금지한다.
- 세션은 최대 8시간, 미활동 30분이다. 인증할 때 DB 시각으로 만료 여부를 확인하면서 마지막 활동 시각을 갱신한다. CSRF 검증에 실패한 요청은 세션을 연장하지 않는다.
- 로그인과 비밀번호 변경은 연결 IP와 정규화한 아이디 조합별로 1분에 40회까지 허용한다. 여러 아이디에 걸친 요청은 연결 IP당 1분에 총 240회까지 허용한다. 두 한도는 프로세스별로 적용한다. 전달 헤더를 신뢰하지 않으며, 프록시를 경유하면 이력에는 프록시 IP가 남고 전체 한도는 공유한다.

### 관리자 관심사 마스터

프로필 편집에 사용하는 관심사는 고정 UUID, 표시 이름, 표시 순서로 관리한다. 초기 스키마에는 시안의 10개 항목이 들어 있다.

관리자 세션과 CSRF 보호 헤더를 사용한다.

| API                                | 동작                                                             |
| ---------------------------------- | ---------------------------------------------------------------- |
| `POST /api/admin/interests`        | `name`과 선택 필드 `sortOrder`로 생성한다. 기본 순서는 1000이다. |
| `PATCH /api/admin/interests/{id}`  | 이름과 순서 중 하나 이상을 수정한다. UUID는 유지한다.            |
| `DELETE /api/admin/interests/{id}` | 항목을 삭제하고 204를 반환한다.                                  |

이름은 공백을 정리한 후 1~40자이며 중복이면 409를 반환한다. 표시 순서는 0 이상의 정수로 낮을수록 먼저 표시한다. 없는 ID를 수정하거나 삭제하면 404를 반환한다.

## 관리자 상품 등록

모든 요청은 `admin-api` 전용이며 관리자 세션이 필요하다.

1. `GET /api/admin/product-categories`에서 `isActive`와 `isLeaf`가 모두 true인 ID를 고른다. 12개 대분류를 포함한 108개 분류(화장품 및 소품 83개, 뷰티 디바이스 25개)가 최초 설치된다. `POST /api/admin/product-categories`에 `name`과 선택값 `sortOrder`를 보낸다. 최상위 분류(`parentId` 생략 또는 null)는 `productType`에 `COSMETIC` 또는 `DEVICE`를 반드시 지정한다. 하위 분류는 `parentId`로 지정한 부모의 종류를 상속하며 다른 종류를 보내면 400을 반환한다. 생성 및 목록 응답 모두 `productType`을 제공한다. 최대 3단계이며 같은 부모 아래 이름 중복 및 이미 상품이 있는 분류에 하위 추가는 409다.
2. `POST /api/admin/products/image-upload-urls`에 `contentType`(image/jpeg, image/png, image/webp)과 `contentLength`(1~10485760바이트)를 보낸다. 반환된 `uploadUrl`에 300초 이내에 같은 형식과 크기로 PUT한 후 `objectKey`를 사용한다.
3. `POST /api/admin/products`에 아래 형식으로 등록한다. 예시 이미지 키는 발급받은 값으로 바꾼다. 같은 브랜드 내 상품명은 유일하다. 이미지 1~20장과 옵션 1~500개는 배열 순서대로 저장하며 첫 이미지가 대표다.

```json
{
  "brandId": "4d40a9fa-8833-4f30-ba31-000000000001",
  "categoryId": "a180a1ac-7554-4e0f-ae3a-000000000005",
  "name": "수분 크림",
  "variants": [{ "price": 25000 }],
  "images": [
    { "objectKey": "products/33333333-3333-4333-8333-333333333333.webp" }
  ]
}
```

옵션이 없는 상품은 `variants: [{}]` 또는 예시처럼 이름 없는 단일 항목을 보낸다. 서버가 '기본' 옵션을 생성한다. 여러 옵션은 각 항목에 서로 다른 `name`이 필요하다. 가격은 옵션별 원 단위 정수이며 생략하면 null이다. 저장소에서 파일 존재 여부를 확인한 뒤 상품, 옵션, 이미지 DB 행을 한 트랜잭션으로 등록한다. 업로드된 파일은 DB 롤백에 포함되지 않는다.

두 API는 비공개 R2 버킷 `cosmetic`을 공유한다. 프로필은 `users/{userId}/profile/`, 상품 이미지는 `products/`에 저장한다. 경로 검증은 애플리케이션에서 수행하며 공용 키는 버킷 전체에 접근할 수 있다. GitHub Actions Secret `R2_ENV`에 `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`를 한 줄에 하나씩 `KEY=value` 원문으로 지정한다. CD가 두 API에 `STORAGE_PROVIDER=r2`를 설정한다. `R2_ENV`가 없으면 Base64 `BACKEND_ENV`의 R2 설정을 사용한다. 저장소 설정이 없으면 업로드와 상품 등록은 503을 반환한다.

## Docker Desktop에서 실행

```sh
bash tools/scripts/start-postgres.sh
bash tools/scripts/connect-backend.sh user-api
bash tools/scripts/connect-backend.sh admin-api
curl -fsS http://127.0.0.1:8081/api/health
```

Docker Desktop은 백엔드를 실행한다. 호스트에서는 `127.0.0.1:8081/api/health`로 상태를 확인한다. 관리자 API는 `127.0.0.1:8082/api/health`에서 확인한다. Quick Tunnel은 사용자 API만 연결한다.

외부 접속을 시험할 때는 Quick Tunnel을 실행하고 로그에 표시된 `https://….trycloudflare.com`의 `/api/health`를 확인한다. 터널을 다시 만들면 주소가 바뀐다.

```sh
docker compose up -d quick-tunnel
docker compose logs -f quick-tunnel
```

외부 테스트를 끝내려면 `docker compose stop quick-tunnel`을 실행한다.

### 고정 도메인 연결

Cloudflare에 등록된 도메인에서 사용할 호스트 이름을 정한다. Cloudflare 대시보드의 **Networking → Tunnels**에서 관리형 터널을 만든 뒤, **Routes → Add route → Published application**에서 호스트 이름과 서비스 URL `http://user-api:3000` (관리자 경로는 `http://admin-api:3000`)을 연결한다.

터널 토큰은 레포 루트의 `.env.tunnel`에 `TUNNEL_TOKEN=값`으로 저장한다. 이 파일은 Git과 Docker 빌드 컨텍스트에서 제외된다.

백엔드가 이미 실행 중이라면 관리형 터널 컨테이너만 추가한다.

```sh
docker compose --env-file .env.tunnel up -d --no-deps --wait managed-tunnel
docker compose --env-file .env.tunnel logs managed-tunnel
```

고정 HTTPS 주소에서 `/api/health`를 확인한 뒤 임시 터널이 더 이상 필요 없으면 `docker compose stop quick-tunnel`을 실행한다.

현재 workers.dev에서는 관리형 터널 하나에 VPC 서비스 두 개를 연결한다. Worker의 `COSMETIC_USER_API`는 `user-api:3000`, `COSMETIC_ADMIN_API`는 `admin-api:3000`에 바인딩한다. [Worker](infra/cloudflare-worker.mjs)는 /api/admin 및 그 하위 경로만 관리자 API에 전달한다.

## GitHub Actions에서 수동 배포

GitHub의 **Actions → Run workflow**에서 각 워크플로를 직접 실행한다. PR 생성과 브랜치 푸시로는 아래 네 워크플로가 시작되지 않는다. 프로덕션 배포는 `main`에서 실행한다.

| 워크플로        | 실행 내용                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend CI** | `user`, `admin`, `mobile` 중 선택한 앱과 공통 패키지를 검증한다.                                                                      |
| **Frontend CD** | 배포할 `user`, `admin`을 선택한다. 현재 `main` 커밋에서 선택한 앱 검사를 통과한 **Frontend CI** 실행 ID를 입력하면 Vercel에 배포한다. |
| **Backend CI**  | 백엔드와 OpenAPI 계약을 검증한다. `main`에서 성공하면 ARM64 이미지를 GHCR에 발행한다.                                                 |
| **Backend CD**  | 이미지를 발행한 **Backend CI** 실행 ID를 입력하면 맥 Docker Desktop에 배포한다.                                                       |

Backend CI와 Backend CD에서 `user-api`와 `admin-api` 체크박스로 실행할 모듈을 하나 이상 선택한다. 기본값은 `user-api`만 선택된 상태다. 공통 테스트와 통합 OpenAPI 검사는 항상 실행한다. CD에서 선택한 모듈의 이미지가 해당 CI 실행에 없으면 교체 전에 실패한다. 두 모듈을 모두 선택하면 관리자, 사용자 순서로 배포하며 복구도 모듈 단위로 진행한다. 두 서비스는 PostgreSQL을 공유하므로 이전 버전과 호환되는 마이그레이션을 작성한다.

관리자 인증에는 PostgreSQL 세션을 사용한다. 기존 공용 관리자 키는 사용하지 않는다.

### 백엔드 이미지 빌드

로컬에서 `docker compose build user-api admin-api`를 실행하면 Docker가 소스에서 Nx 빌드를 수행한다. CI에서는 `verify`가 만든 `apps/backend/dist/<target>`를 BuildKit의 `backend-dist` 컨텍스트로 전달해 같은 코드를 다시 컴파일하지 않는다. PostgreSQL 마이그레이션과 API 검증을 통과하면 `main`에서만 같은 실행의 빌드 결과를 ARM64 러너로 전달한다. 발행한 이미지는 다이제스트로 다시 받아 헬스 체크를 통과해야 CD에서 사용할 수 있다.

실행 이미지는 Node.js 24 Slim에 백엔드 운영 의존성, 빌드 결과, 마이그레이션 SQL·메타데이터와 실행기를 담는다. 새 런타임 패키지는 루트와 `apps/backend/package.json`에 함께 선언하고 잠금 파일을 갱신한다. CI와 CD 실행 방법은 위 표와 같다.

### 맥 백엔드 배포

GitHub 호스팅 러너가 Tailscale을 통해 맥의 SSH에 접속한다. 선택한 CI의 이미지 다이제스트를 내려받아 다음 순서로 배포한다.

1. 일회성 컨테이너가 같은 이미지의 `apps/backend/db/migrations`와 DB 이력을 대조한다. 맥의 `~/.config/cosmetic-onprem/postgres-password`를 표준 입력으로 전달하며 GitHub Secrets나 WAS에 관리자 비밀번호를 넣지 않는다.
2. `cosmetic_adm`으로 미적용 SQL을 트랜잭션 안에서 실행한다. 적용 이력 불일치, 동시 실행 잠금 실패 또는 SQL 오류가 발생하면 기존 WAS를 교체하지 않는다.
3. 성공하면 `cosmetic_svc`로 새 WAS를 시작하고 해당 컨테이너의 `/api/ready`와 `/api/test`를 확인한다. 검증 실패 시 이전 WAS로 복구하지만 이미 커밋한 DB 변경은 유지된다. 기존 WAS와 호환되는 변경부터 배포하고 열 삭제 같은 작업은 이후 릴리스로 분리한다.

`BACKEND_ENV`의 DB 설정은 `PGHOST=postgres`, `PGPORT=5432`, `PGDATABASE=cosmetic`, `PGUSER=cosmetic_svc`를 사용한다. 앱 계정의 `PGPASSWORD`는 배포 시 Docker Secret으로 전달한다. DB 연결 URL과 마이그레이션 계정은 포함하지 않는다. 마이그레이션 실행기가 포함된 이미지부터 배포할 수 있다.

- 맥에서 원격 로그인과 Docker Desktop을 켜고 Docker Desktop 사용자의 `~/.ssh/cosmetic-release-v1/` 아래에 검토한 `compose.yaml`, `infra/compose.deploy.yaml`, `tools/scripts/{backend-env,deploy-onprem,receive-cosmetic-ssh}.sh`를 원래 상대 경로대로 설치한다. 이 파일은 CD에서 덮어쓰지 않으며 변경 시 관리자가 다시 설치한다.
- `authorized_keys`의 Cosmetic 전용 공개 키 앞에 `from="100.64.0.0/10",restrict,command="/bin/bash ~/.ssh/cosmetic-release-v1/tools/scripts/receive-cosmetic-ssh.sh"`를 지정한다. 동일한 키에 대한 기존 무제한 항목을 남기지 않는다. 다른 저장소의 키를 공유하지 않는다.
- 러너는 `cosmetic-check-v1` 응답을 확인한 뒤 `cosmetic-deploy-v1`으로 이미지 다이제스트와 인증·환경 데이터를 전달한다. 수신기는 고정된 Cosmetic GHCR 경로만 허용하고 임의 명령과 원격 Compose 파일을 받지 않는다. 검증 포트는 서비스별로 고정한다.
- Tailscale OAuth 클라이언트에 tag:cosmetic-ci로 임시 기기를 등록할 권한을 주고 이 태그에서 배포 맥의 TCP 22번으로 접근을 허용한다.
- Actions Variables에 TS_OAUTH_CLIENT_ID, COSMETIC_SSH_HOST (사용자@MagicDNS이름), COSMETIC_SSH_KNOWN_HOSTS (맥에서 지문을 확인한 호스트 키), COSMETIC_PUBLIC_URL을 등록한다. Secrets에 TS_OAUTH_SECRET과 COSMETIC_SSH_KEY를 넣는다.

### 백엔드 환경변수

운영 맥의 인증 정보는 최초 설치 시 생성한다. 앱 전용 파일은 한 줄에 하나씩 따옴표 없이 KEY=value 형식으로 작성한다. PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD가 필수이며 PGUSER는 cosmetic_svc를 사용한다. 관리자 계정은 맥에서만 관리한다.

```sh
base64 < .env.backend | tr -d '\n' | gh secret set BACKEND_ENV -R meonjal/29th-Team-MEONJALDAN-cosmetic
```

Backend CD에 배포할 이미지의 성공한 CI 실행 ID를 입력한다. SSH로 전송한 값을 맥에서 디코딩한다. 앱 비밀번호는 Compose secret으로, 나머지 값은 env_file의 raw 형식으로 전달한다. 준비 상태 검사를 통과하면 맥의 ~/.config/cosmetic-onprem/<target>.env에 권한 600으로 저장한다. 실패하면 직전 설정과 이미지 복구를 시도한다. 환경 파일은 별도로 보관한다. 비밀번호 변경 시 PostgreSQL 계정과 맥의 postgres-service-password도 동기화해야 한다.

## Vercel 배포

`user`와 `admin`은 Vercel 프로젝트를 하나씩 둔다. 각 프로젝트의 **Settings → Build and Deployment → Root Directory**를 `apps/web/user`, `apps/web/admin`으로 지정한다. 빌드 명령은 앱 폴더의 `vercel.json`이 정한다. `pnpm nx build <앱>`으로 빌드해야 `apps/shared/api-client` 같은 의존 패키지가 먼저 빌드된다. 앱 폴더에서 `next build`만 실행하면 타입 검사에서 실패한다.

Vercel 프로젝트의 Git 연동은 연결해 둔다. 앱별 `vercel.json`의 `git.deploymentEnabled` 설정이 PR과 푸시에서 자동 배포를 막는다. GitHub 저장소의 **Settings → Secrets and variables → Actions**에 다음 값을 등록한다.

| 종류     | 이름                      | 값                                       |
| -------- | ------------------------- | ---------------------------------------- |
| Secret   | `VERCEL_TOKEN`            | 두 Vercel 프로젝트에 배포할 수 있는 토큰 |
| Variable | `VERCEL_ORG_ID`           | 두 프로젝트를 소유한 Vercel 팀 ID        |
| Variable | `VERCEL_USER_PROJECT_ID`  | 사용자 웹 Vercel 프로젝트 ID             |
| Variable | `VERCEL_ADMIN_PROJECT_ID` | 운영자 웹 Vercel 프로젝트 ID             |
| Variable | `COSMETIC_PUBLIC_URL`     | 맥 백엔드의 공개 HTTPS 주소              |

Frontend CD는 브라우저가 같은 Vercel 도메인의 `/api`를 사용하도록 빌드하고, Next.js가 해당 요청을 `COSMETIC_PUBLIC_URL`로 전달하도록 설정한다.

## 검증

| 명령                | 내용                                  |
| ------------------- | ------------------------------------- |
| `pnpm check`        | 바뀐 프로젝트의 lint, typecheck, test |
| `pnpm e2e`          | 백엔드 E2E, 웹 E2E (Playwright)       |
| `pnpm format`       | Prettier 적용                         |
| `pnpm docs:check`   | 문서 링크·구성 표 검사                |
| `pnpm api:check`    | OpenAPI 요청·응답 예시 검증           |
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
