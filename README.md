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

[환경 변수 예시](apps/backend/.env.example)를 참고해 빈 PostgreSQL DB의 접속 URL을 `DATABASE_URL`로 내보낸 뒤 최초 한 번 [초기 스키마](apps/backend/db/init.sql)를 적용한다. URL이 없으면 DB가 필요한 API는 503을 반환한다. 헬스 체크와 명세 생성은 DB 없이 실행할 수 있다.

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

`POST /api/samples`에 `{"name":"토너"}`를 보내고 응답의 `data.id`로 `GET /api/samples/{id}`를 호출한다. 쓰기와 조회 모두 Drizzle을 사용한다. `READ_DATABASE_URL`을 생략하면 두 풀이 같은 DB에 연결된다. SQL 변경 시 `pnpm nx run backend:lint-sql`로 Squawk 검사를 실행한 뒤 `pnpm nx e2e backend`로 빈 PostgreSQL에 초기 스키마를 적용해 검증한다. [업무 모듈 작성 규칙](apps/backend/AGENTS.md)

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

사용자 웹의 `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI`, `API_ORIGIN`을 [환경 변수 예시](apps/web/user/.env.example)에 맞게 설정한다. 카카오 개발자 콘솔에는 사용자 웹과 같은 Origin의 `/callback`을 정확히 등록한다. 사용자는 해당 Origin으로 접속한다. 운영 환경에서는 HTTPS를 사용한다.

로그인 버튼에서 카카오 인증으로 이동한 뒤 콜백이 state와 유효 시간을 확인하고 서버에서 인가 코드를 교환한다. 서비스가 신규 계정으로 응답하면 필수·선택 동의를 표시하고 새 로그인 요청으로 가입을 완료한다. 브라우저와 WebView는 같은 Origin의 `/api`로 내 프로필을 조회하거나 로그아웃한다.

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

별명은 한글·영문·숫자 2~12자다. 관심사는 목록에 존재하는 UUID를 중복 없이 1개 이상 보낸다. 별명, 이미지, 관심사는 필수이고 잘못된 요청은 400과 함께 전체 변경을 롤백한다. 사용자가 선택한 마스터를 관리자가 삭제하려 하면 409를 반환한다.

### 선호 브랜드 마스터

공개 API `GET /api/brands?query=피치`는 브랜드 이름의 일부로 검색한다. 검색은 영문 대소문자를 구분하지 않는다. 검색어를 생략하면 모든 브랜드가 검색 대상이다. 응답은 `{ data: [{ id, name, sortOrder }], pagination: { nextCursor } }`이며 표시 순서와 UUID 순으로 정렬한다. 첫 요청은 cursor를 생략하고, 다음 요청은 같은 검색어와 직전 응답의 nextCursor를 cursor에 전달한다. 검색어를 변경하면 첫 페이지부터 조회한다. 마지막 페이지에서는 nextCursor가 null이다. 두 목록 모두 limit의 기본값은 20이며 1~100을 허용한다.

프로필 PUT에서 `preferredBrandIds`를 보내면 본인의 선호 브랜드 전체를 교체한다. 생략하면 기존 선택을 유지하며, 빈 배열을 보내면 모두 해제한다. 중복되거나 존재하지 않는 ID가 있으면 프로필 변경 전체를 취소한다. 프로필 GET의 `preferredBrands`는 같은 형식과 정렬 순서를 따르며 미선택 시 빈 배열이다.

관리자는 관심사와 같은 관리자 키로 `POST /api/admin/brands`에서 생성하고 `PATCH /api/admin/brands/{id}`에서 이름이나 표시 순서를 수정한다. `DELETE /api/admin/brands/{id}`는 성공하면 204, 사용자가 선택 중이면 409를 반환한다. 시안의 브랜드 16개가 초기 등록된다.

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

### 관리자 관심사 마스터

프로필 편집에 사용하는 관심사는 고정 UUID, 표시 이름, 표시 순서로 관리한다. 초기 스키마에는 시안의 10개 항목이 들어 있다.

관리자 서버가 32바이트 이상의 무작위 `ADMIN_API_KEY`를 `X-Admin-Api-Key` 헤더로 전달한다. 브라우저 번들이나 공개 환경 변수에는 키를 넣지 않는다. Swagger에서는 `adminApiKey` 인증을 사용한다.

| API                                | 동작                                                             |
| ---------------------------------- | ---------------------------------------------------------------- |
| `POST /api/admin/interests`        | `name`과 선택 필드 `sortOrder`로 생성한다. 기본 순서는 1000이다. |
| `PATCH /api/admin/interests/{id}`  | 이름과 순서 중 하나 이상을 수정한다. UUID는 유지한다.            |
| `DELETE /api/admin/interests/{id}` | 항목을 삭제하고 204를 반환한다.                                  |

이름은 공백을 정리한 후 1~40자이며 중복이면 409를 반환한다. 표시 순서는 0 이상의 정수로 낮을수록 먼저 표시한다. 없는 ID를 수정하거나 삭제하면 404를 반환한다.

## Docker Desktop에서 실행

```sh
docker compose up --build --wait
curl -fsS http://127.0.0.1:8080/ -o /dev/null
curl -fsS http://127.0.0.1:8080/api/health
```

사용자 웹과 API는 같은 주소를 사용한다. 호스트에서는 `127.0.0.1:8080`으로 접속한다. 다른 로컬 포트가 필요하면 `COSMETIC_HTTP_PORT`를 지정한다.

운영자 웹은 맥의 `http://127.0.0.1:4300`에서 접속한다. 같은 주소의 `/api/health`는 Docker 네트워크의 백엔드로 연결된다.

외부 접속을 시험할 때는 Quick Tunnel을 실행하고 로그에 표시된 `https://….trycloudflare.com`에서 웹과 `/api/health`를 확인한다. URL을 아는 사람은 접근할 수 있으며 터널을 다시 만들면 주소가 바뀐다.

```sh
docker compose up -d quick-tunnel
docker compose logs -f quick-tunnel
```

외부 테스트를 끝내려면 `docker compose stop quick-tunnel`을 실행한다.

### 고정 도메인 연결

Cloudflare에 등록된 도메인에서 사용할 호스트 이름을 정한다. Cloudflare 대시보드의 **Networking → Tunnels**에서 관리형 터널을 만든 뒤, **Routes → Add route → Published application**에서 호스트 이름과 서비스 URL `http://gateway:8080`을 연결한다.

터널 토큰은 레포 루트의 `.env.tunnel`에 `TUNNEL_TOKEN=값`으로 저장한다. 이 파일은 Git과 Docker 빌드 컨텍스트에서 제외된다.

웹과 API가 이미 실행 중이라면 관리형 터널 컨테이너만 추가한다.

```sh
docker compose --env-file .env.tunnel up -d --no-deps --wait managed-tunnel
docker compose --env-file .env.tunnel logs managed-tunnel
```

고정 HTTPS 주소에서 웹과 `/api/health`를 확인한 뒤 임시 터널이 더 이상 필요 없으면 `docker compose stop quick-tunnel`을 실행한다.

보유한 도메인이 없다면 Cloudflare Workers의 `workers.dev` 주소를 사용할 수 있다. **Compute → VPC**에서 관리형 터널을 사용해 호스트 `gateway`, HTTP 포트 `8080`인 VPC Service를 만든다. Worker에 `COSMETIC_GATEWAY` 이름으로 이 VPC Service를 바인딩하고 [프록시 코드](infra/cloudflare-worker.mjs)를 배포한다. Workers VPC는 베타 기간에 무료이며 Workers 무료 플랜의 한도가 적용된다.

## GitHub Actions에서 수동 배포

**Frontend CI**와 **Backend CI**는 PR 및 `main` 변경에서 독립적으로 실행된다. **Actions → Run workflow**에서도 각각 실행할 수 있다.

- **Frontend CI**는 `user`, `admin`, `mobile`을 체크박스로 선택한다. 레포 공통 검사와 선택한 앱의 검사가 병렬로 실행된다. `main`에서는 공통 검사와 해당 앱 검사가 성공한 사용자 웹과 운영자 웹의 `linux/arm64` 이미지를 각각 GHCR에 발행한다. 모바일은 Expo 번들을 검사한다.
- **Backend CI**에서 `backend`를 선택하면 API 서버 검사와 OpenAPI 생성물 검사를 병렬로 실행한다. `main`에서 두 검사가 성공하면 `linux/arm64` 백엔드 이미지를 GHCR에 발행한다.

**Frontend CD**에서 `user`, `admin` 중 하나 이상을 선택하고, 선택한 이미지를 모두 발행한 **Frontend CI** 실행 ID를 입력한다. 두 이미지를 먼저 검증한 뒤 사용자 웹, 운영자 웹 순서로 배포한다. **Backend CD**는 `backend`를 선택하고 **Backend CI** 실행 ID를 입력한다.

CI와 CD 잡은 GitHub 호스팅 러너에서 실행된다. CD는 GitHub에 배포 요청을 등록하고 GitHub OIDC 토큰이 포함된 HTTPS 요청을 기존 Cloudflare Tunnel을 통해 맥으로 보낸다. Nginx의 `/_onprem/deployments/` 경로가 호스트의 루프백 배포 에이전트로 요청을 전달한다. 에이전트는 요청을 인증하고 이미지 다이제스트가 지정된 서비스를 Docker에서 교체한다. CD는 배포가 진행되는 동안 GitHub Deployments에서 결과를 확인한다. 배포 후 공개 웹과 `/api/health`를 검사하고, 운영자 웹 배포 때는 맥에서 운영자 웹과 API 응답도 확인한다. 검증에 실패한 서비스는 이전 이미지로 복구한다. 첫 운영자 웹 배포에 실패하면 해당 컨테이너를 중지한다. 성공 또는 실패는 GitHub Deployments와 CD 실행 결과에 표시된다.

Docker Desktop을 사용하는 맥에서 초기 설정을 한 번 실행한다. Node.js 22 이상과 `docker`, `gh`, `curl`, `jq`가 필요하다. 기존 설치에 저장된 토큰은 재사용한다.

```sh
bash tools/scripts/install-onprem-deploy-agent.sh
```

- 저장소 토큰은 이 레포에 한정된 fine-grained PAT이며, `Actions: Read`, `Deployments: Read and write`가 필요하다.
- GHCR 이미지를 내려받는 계정과 `read:packages` 범위의 classic PAT를 별도로 입력한다. 토큰 파일은 맥 사용자 전용 디렉터리에 저장된다.
- GitHub 저장소 변수 `COSMETIC_PUBLIC_URL`은 `https://cosmetic-onprem.meonjaldan.workers.dev`로 설정한다. Cloudflare 토큰은 기존 맥의 `.env.tunnel`에 보관한다.

맥 사용자가 로그인하고 Docker Desktop과 관리형 터널이 켜져 있어야 한다. 게이트웨이 설정을 적용한 뒤 공개 주소에서 인증 없는 배포 요청이 HTTP 401을 반환하는지 확인한다.

```sh
docker compose up -d --no-deps --force-recreate --wait gateway
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://cosmetic-onprem.meonjaldan.workers.dev/_onprem/deployments/1
```

상태는 `launchctl print "gui/$(id -u)/com.cosmetic.onprem-deploy"`로, 로그는 `~/Library/Application Support/CosmeticDeploy/agent.log`에서 확인한다. 에이전트 스크립트를 갱신할 때는 설치 명령을 다시 실행한다.

## Vercel 배포

`user`와 `admin`은 Vercel 프로젝트를 하나씩 둔다. 각 프로젝트의 **Settings → Build and Deployment → Root Directory**를 `apps/web/user`, `apps/web/admin`으로 지정한다. 빌드 명령은 앱 폴더의 `vercel.json`이 정한다. `pnpm nx build <앱>`으로 빌드해야 `apps/shared/api-client` 같은 의존 패키지가 먼저 빌드된다. 앱 폴더에서 `next build`만 실행하면 타입 검사에서 실패한다.

환경 변수 `NEXT_PUBLIC_API_URL`은 Vercel 프로젝트 설정에 등록한다. Vercel 빌드 환경에는 `.git`이 없을 수 있어 `prepare` 스크립트는 `.git`이 있을 때만 git hook을 설치한다.

## 검증

| 명령                | 내용                                  |
| ------------------- | ------------------------------------- |
| `pnpm check`        | 바뀐 프로젝트의 lint, typecheck, test |
| `pnpm e2e`          | 백엔드 E2E, 웹 E2E (Playwright)       |
| `pnpm format`       | Prettier 적용                         |
| `pnpm docs:check`   | 문서 링크·구성 표 검사                |
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
