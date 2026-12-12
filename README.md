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

[환경 변수 예시](apps/backend/.env.example)를 참고해 빈 PostgreSQL DB의 접속 URL을 `DATABASE_URL`로 내보낸 뒤 최초 한 번 [초기 스키마](apps/backend/db/init.sql)를 적용한다. 기존 samples 테이블만 있는 DB에는 [소셜 로그인 변경 SQL](apps/backend/db/changes/2026-12-11_01_social_login.sql)을 적용한다. URL이 없으면 DB가 필요한 API는 503을 반환한다. 헬스 체크와 명세 생성은 DB 없이 실행할 수 있다.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/backend/db/init.sql
pnpm nx serve backend
```

### 공통 API 응답

로컬 서버의 [Swagger UI](http://localhost:3000/docs)에서 API를 펼치고 **Responses**의 상태 코드를 확인한다. 예시가 여러 개인 상태에서는 **Examples**에서 업무 오류 코드나 필드명을 선택하면 해당 JSON 본문을 볼 수 있다. 204 응답은 설명에 본문 없음을 표시한다.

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

`POST /api/samples`에 `{"name":"토너"}`를 보내고 응답의 `data.id`로 `GET /api/samples/{id}`를 호출한다. TypeORM으로 등록하고 별도 연결에서 Reylo로 조회한다. `READ_DATABASE_URL`을 생략하면 같은 DB에 연결한다. [업무 모듈 작성 규칙](apps/backend/AGENTS.md)에 따라 조회 SQL 또는 스키마 변경 시 Docker를 실행하고 `pnpm nx run backend:generate-queries`로 조회 모듈을 갱신한다.

### 카카오·Apple 소셜 로그인

서버에 `KAKAO_CLIENT_ID`(카카오 OIDC를 활성화한 앱의 ID 토큰 aud), `APPLE_CLIENT_ID`(Apple 클라이언트의 Bundle ID 또는 Services ID), `ACCESS_TOKEN_SECRET`(32바이트 이상의 무작위 서명 키)을 설정한다. 각 제공자는 설정한 audience 하나를 허용한다.

로그인 API 경로는 `POST /api/users/social-login`이다. [auth](apps/backend/src/auth/auth.module.ts)가 외부 신원과 서비스 JWT를 검증하고, [user](apps/backend/src/user/user.module.ts)는 회원 프로필을 생성·조회·수정한다. 최초 가입에서 프로필 생성, 소셜 계정 연결, nonce 소비는 하나의 DB 트랜잭션에 참여한다. JWT 발급에 실패하면 모두 롤백된다.

기존 DB를 업그레이드할 때는 이전 API를 중지하고 DB를 백업한 뒤, 앞선 변경 SQL이 모두 적용된 상태에서 [소셜 계정 분리 SQL](apps/backend/db/changes/2026-12-12_04_social_accounts.sql)을 한 번 실행한다. 이 SQL은 기존 회원 ID를 유지한 채 제공자와 계정 ID를 `social_accounts`로 옮긴다. 빈 DB는 초기 스키마만 적용한다.

1. 클라이언트는 로그인마다 안전한 난수 32바이트를 생성해 base64url 패딩 없이 또는 hex로 인코딩한다. 이 문자열이 `rawNonce`다. 문자열의 SHA-256 해시를 소문자 hex로 변환해 제공자의 로그인 요청에 `nonce`로 전달한다.
2. 발급 후 10분 이내에 `POST /api/users/social-login`으로 `provider`(`kakao` 또는 `apple`), `idToken`, `rawNonce`를 JSON으로 보낸다. 카카오는 선택 필드 `kakaoAccessToken`을 함께 보내면 동의한 이름·전화번호·이메일·프로필 이미지를 UserInfo에서 읽는다. Apple 최초 동의 시 받은 표시 이름은 `appleName`으로 전달한다.
3. 최초 가입 시 제공된 프로필을 저장하고 없는 항목은 `null`로 둔다. 같은 제공자와 계정 ID로 로그인하면 기존 프로필을 보존한다. Apple 표시 이름과 이메일은 계정 식별이나 본인 확인에 쓰지 않는다.
4. 성공 시 HTTP 200과 `{ data: { userId, accessToken, expiresIn } }`을 반환한다. 서비스 Bearer JWT는 3,600초간 유효하다. 입력 오류는 400, 인증 실패·nonce 재사용은 401, 설정 누락·인증 서비스 장애는 503이다. 재로그인할 때 새 nonce로 시작한다.

`pnpm nx e2e backend`는 Docker에서 별도 PostgreSQL을 띄우고 테스트용 RSA 키와 모의 제공자 응답으로 인증을 검증한다.

### 마이페이지 프로필과 관심사·선호 브랜드

마이페이지 진입 시 `GET /api/users/me/profile`에 서비스 Bearer JWT를 보내면 응답의 `data`에서 `{ nickname, profileImageUrl, profileImageUrls, profileImageObjectKeys, interests, preferredBrands }`를 한 번에 받는다. 미설정 별명과 이미지는 `null`이며, 가입 시 받은 대표 이미지가 있으면 그 URL을 반환한다. 선택한 관심사가 없으면 `interests`는 빈 배열이다. 항목 형식과 순서는 내 관심사 목록과 같다.

| API                           | 인증              | 응답                                                                                                       |
| ----------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /api/interests`          | 공개              | 관심사 마스터를 표시 순서, UUID 순으로 페이지 조회한다.                                                    |
| `PUT /api/users/me/profile`   | 서비스 Bearer JWT | 별명, 프로필 사진 목록, 관심사와 선호 브랜드를 한 번에 교체하고 204를 반환한다.                            |
| `GET /api/users/me/interests` | 서비스 Bearer JWT | 응답의 `data`에 본인이 선택한 관심사를 표시 순서, UUID 순의 배열로 반환한다. 최초 저장 전에는 빈 배열이다. |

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

R2 사진은 업로드 PUT 성공 후 발급받았던 `objectKey`를 `profileImageObjectKeys`에 순서대로 최대 5개 보낸다. 서버는 본인 소유 경로의 키인지 확인한 뒤 저장소에 실제 객체가 있는지 확인한다. 중복·타 사용자·없는 키는 400이며 기존 프로필은 유지된다. 빈 배열은 사진 선택을 모두 해제한다. 변경이 커밋되면 새 목록에서 빠진 비공개 키만 저장소에서 삭제한다. 순서 변경은 객체를 유지하며, 외부 이미지 URL에는 삭제 요청을 보내지 않는다. 204는 프로필 저장 완료를 의미한다. 일시적인 스토리지 장애가 있으면 서버가 삭제를 재시도한다. 삭제한 키로 다시 등록하려면 새 키를 발급받아 업로드한다. 기존 DB에는 [사진 삭제 대기열 SQL](apps/backend/db/changes/2026-12-12_03_retired_profile_photos.sql)도 적용한다. DB에는 키만 저장한다. 내 프로필 GET은 키 배열과 5분 유효한 GET URL 목록(`profileImageUrls`)을 같은 순서로 반환한다. `profileImageUrl`은 그 첫 URL이며, 만료되면 프로필을 다시 조회한다. 기존 DB에는 [사진 키 변경 SQL](apps/backend/db/changes/2026-12-12_02_profile_image_object_keys.sql)을 적용한다.

기존 클라이언트의 `profileImageUrls`에는 HTTP(S) URL을 최대 5개 보낸다. 전달한 순서대로 사진 목록을 교체하고 첫 사진을 대표 이미지로 사용한다. 빈 배열을 보내면 모든 사진을 지운다. GET은 같은 순서의 `profileImageUrls`와 첫 URL인 `profileImageUrl`을 반환한다. 사진이 없으면 각각 `[]`와 `null`이다. 기존 클라이언트는 단일 `profileImageUrl`로 대표 사진만 바꿀 수 있으며 추가 사진은 유지된다. 세 사진 입력 필드 중 하나만 보내야 한다. 기존 DB에는 [프로필 사진 변경 SQL](apps/backend/db/changes/2026-12-12_01_profile_images.sql)을 적용한다. 가입 시 받은 기존 대표 사진도 목록의 첫 항목이 된다.

별명은 한글·영문·숫자 2~12자다. 관심사는 목록에 존재하는 UUID를 중복 없이 1개 이상 보낸다. 별명, 이미지, 관심사는 필수이고 잘못된 요청은 400과 함께 전체 변경을 롤백한다. 사용자가 선택한 마스터를 관리자가 삭제하려 하면 409를 반환한다. 기존 DB에는 관심사 마스터 적용 후 [프로필 변경 SQL](apps/backend/db/changes/2026-12-11_03_user_profile.sql)을 적용한다.

### 선호 브랜드 마스터

공개 API `GET /api/brands?query=피치`는 브랜드 이름의 일부로 검색한다. 검색은 영문 대소문자를 구분하지 않는다. 검색어를 생략하면 모든 브랜드가 검색 대상이다. 응답은 `{ data: [{ id, name, sortOrder }], pagination: { nextCursor } }`이며 표시 순서와 UUID 순으로 정렬한다. 첫 요청은 cursor를 생략하고, 다음 요청은 같은 검색어와 직전 응답의 nextCursor를 cursor에 전달한다. 검색어를 변경하면 첫 페이지부터 조회한다. 마지막 페이지에서는 nextCursor가 null이다. 두 목록 모두 limit의 기본값은 20이며 1~100을 허용한다.

프로필 PUT에서 `preferredBrandIds`를 보내면 본인의 선호 브랜드 전체를 교체한다. 생략하면 기존 선택을 유지하며, 빈 배열을 보내면 모두 해제한다. 중복되거나 존재하지 않는 ID가 있으면 프로필 변경 전체를 취소한다. 프로필 GET의 `preferredBrands`는 같은 형식과 정렬 순서를 따르며 미선택 시 빈 배열이다.

관리자는 관심사와 같은 관리자 키로 `POST /api/admin/brands`에서 생성하고 `PATCH /api/admin/brands/{id}`에서 이름이나 표시 순서를 수정한다. `DELETE /api/admin/brands/{id}`는 성공하면 204, 사용자가 선택 중이면 409를 반환한다. 기존 DB에는 프로필 변경 SQL 다음에 [선호 브랜드 변경 SQL](apps/backend/db/changes/2026-12-11_04_preferred_brands.sql)을 한 번 적용한다. 시안의 브랜드 16개가 초기 등록된다.

### 프로필 사진의 비공개 업로드

프로필 사진의 허용 형식·크기, 사용자별 키 생성·소유권 검증은 `user` 모듈에서 담당한다. `storage` 모듈은 업무별 경로를 해석하지 않고 공용 `ObjectStoragePort`로 PUT·GET 서명, 존재 확인, 삭제를 제공한다.

로그인한 사용자는 `POST /api/storage/upload-urls`에 서비스 Bearer JWT와 `{"contentType":"image/png","contentLength":12345}`를 보낸다. 프로필 사진은 JPEG, PNG, WebP를 지원하며 파일당 최대 10 MiB다. 응답의 `data`에는 사용자별 무작위 `objectKey`, 5분간 유효한 `uploadUrl`, `expiresInSeconds`가 있다.

브라우저에서는 실제 파일의 `type`과 `size`로 URL을 발급받고, 아래처럼 파일 본문을 그대로 PUT한다. 브라우저가 파일 크기로 Content-Length를 설정한다. 서명 URL에는 서비스 JWT를 보내지 않는다.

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

### 관리자 관심사 마스터

프로필 편집에 사용하는 관심사는 고정 UUID, 표시 이름, 표시 순서로 관리한다. 초기 스키마에는 시안의 10개 항목이 들어 있다. 기존 DB에는 [관심사 변경 SQL](apps/backend/db/changes/2026-12-11_02_interests.sql)을 한 번 적용한다.

관리자 서버가 32바이트 이상의 무작위 `ADMIN_API_KEY`를 `X-Admin-Api-Key` 헤더로 전달한다. 브라우저 번들이나 공개 환경 변수에는 키를 넣지 않는다. Swagger에서는 `adminApiKey` 인증을 사용한다.

| API                                | 동작                                                             |
| ---------------------------------- | ---------------------------------------------------------------- |
| `POST /api/admin/interests`        | `name`과 선택 필드 `sortOrder`로 생성한다. 기본 순서는 1000이다. |
| `PATCH /api/admin/interests/{id}`  | 이름과 순서 중 하나 이상을 수정한다. UUID는 유지한다.            |
| `DELETE /api/admin/interests/{id}` | 항목을 삭제하고 204를 반환한다.                                  |

이름은 공백을 정리한 후 1~40자이며 중복이면 409를 반환한다. 표시 순서는 0 이상의 정수로 낮을수록 먼저 표시한다. 없는 ID를 수정하거나 삭제하면 404를 반환한다.

## 검증

| 명령                | 내용                                  |
| ------------------- | ------------------------------------- |
| `pnpm check`        | 바뀐 프로젝트의 lint, typecheck, test |
| `pnpm e2e`          | 백엔드 E2E, 웹 E2E (Playwright)       |
| `pnpm format`       | Prettier 적용                         |
| `pnpm docs:check`   | 문서 링크·구성 표 검사                |
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
