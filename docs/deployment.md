# 배포와 운영

[문서 안내](README.md) · [배포 설계](adr/0002-onprem-deployment.md) · [인증 설정](../apps/backend/docs/authentication.md) · [R2 환경 변수](../apps/backend/docs/storage.md)

pnpm 명령은 `apps/`에서, 나머지 명령은 저장소 루트에서 실행한다. 기존 환경의 백엔드는 main 병합으로 배포한다. 웹 또는 개별 API를 배포할 때는 [수동 워크플로](#github-actions에서-수동-배포)에서 시작한다. 새 환경을 구성할 때는 아래 Docker 설정과 [Vercel 설정](#vercel-배포)을 확인한다.

## Docker Desktop에서 실행

기본 구성은 [infra/compose.yaml](../infra/compose.yaml)에 있다. `pnpm infra:ps`와 `pnpm infra:logs`로 상태와 로그를 확인한다. `pnpm infra:up`은 두 API를 실행하고 `pnpm infra:down`은 API를 내린다. PostgreSQL은 별도로 관리하며 처음 구성할 때는 아래 스크립트로 DB 설정과 마이그레이션을 먼저 처리한다. 환경 파일 기본 위치는 저장소 루트의 `.env.user-api`, `.env.admin-api`다. 경로를 환경 변수로 재정의할 때는 절대 경로를 사용한다.

```sh
bash tools/scripts/database/start-postgres.sh
bash tools/scripts/deploy/connect-backend.sh user-api
bash tools/scripts/deploy/connect-backend.sh admin-api
curl -fsS http://127.0.0.1:8081/health/liveness
```

Docker Desktop은 백엔드를 실행한다. 호스트에서는 `127.0.0.1:8081/health/liveness`로 상태를 확인한다. 관리자 API는 `127.0.0.1:8082/health/liveness`에서 확인한다. Quick Tunnel은 사용자 API만 연결한다.

외부 접속을 시험할 때는 Quick Tunnel을 실행하고 로그에 표시된 `https://….trycloudflare.com`의 `/health/liveness`를 확인한다. 터널을 다시 만들면 주소가 바뀐다.

```sh
docker compose -f infra/compose.yaml up -d quick-tunnel
docker compose -f infra/compose.yaml logs -f quick-tunnel
```

외부 테스트를 끝내려면 `docker compose -f infra/compose.yaml stop quick-tunnel`을 실행한다.

### 고정 도메인 연결

Cloudflare에 등록된 도메인에서 사용할 호스트 이름을 정한다. Cloudflare 대시보드의 **Networking → Tunnels**에서 관리형 터널을 만든 뒤, **Routes → Add route → Published application**에서 호스트 이름과 서비스 URL `http://user-api:3000` (관리자 경로는 `http://admin-api:3000`)을 연결한다.

터널 토큰은 레포 루트의 `.env.tunnel`에 `TUNNEL_TOKEN=값`으로 저장한다. 이 파일은 Git과 Docker 빌드 컨텍스트에서 제외된다.

백엔드가 이미 실행 중이라면 관리형 터널 컨테이너만 추가한다.

```sh
docker compose -f infra/compose.yaml --env-file .env.tunnel up -d --no-deps --wait managed-tunnel
docker compose -f infra/compose.yaml --env-file .env.tunnel logs managed-tunnel
```

고정 HTTPS 주소에서 `/health/liveness`를 확인한 뒤 임시 터널이 더 이상 필요 없으면 `docker compose -f infra/compose.yaml stop quick-tunnel`을 실행한다.

## API Worker 배포

사용자와 관리자 전용 Worker는 각각 아래 표의 VPC 서비스 하나에 연결된다. 두 서비스가 공유하는 **관리형 Tunnel `cosmetic-onprem`은 유지한다.** 이 터널을 중지하거나 삭제하면 두 API 모두 외부에서 접근할 수 없다.

기존 통합 Worker `cosmetic-onprem`과 `backend:3000`을 가리키던 VPC 서비스 `cosmetic-gateway`는 삭제했다. 배포와 복구에는 아래 전용 주소만 사용한다.

| 대상                                                   | Worker 주소                                       | 유일한 VPC 바인딩    | 내부 주소        |
| ------------------------------------------------------ | ------------------------------------------------- | -------------------- | ---------------- |
| [사용자](../infra/cloudflare/user-api/wrangler.jsonc)  | https://cosmetic-user-api.meonjaldan.workers.dev  | `COSMETIC_USER_API`  | `user-api:3000`  |
| [관리자](../infra/cloudflare/admin-api/wrangler.jsonc) | https://cosmetic-admin-api.meonjaldan.workers.dev | `COSMETIC_ADMIN_API` | `admin-api:3000` |

저장소 루트에서 Workers 스크립트 편집과 기존 VPC 서비스 바인딩 권한이 있는 Cloudflare 계정으로 인증한다. 스크립트는 대상 하나만 배포하고 외부 상태, 실제 응답 서버, 반대편 경로 차단을 확인한다.

```sh
node --test infra/cloudflare/worker.test.mjs
bash tools/scripts/deploy/deploy-worker.sh user
bash tools/scripts/deploy/deploy-worker.sh admin
```

회원 조회는 백엔드 배포 후 사용자·관리자 Worker를 각각 갱신한다. 관리자 Worker는 `GET /api/users`와 `GET /api/users/{회원 UUID}` 및 두 요청의 GET 사전 요청을 허용한다. 로그아웃 상태에서 두 경로는 관리자 도메인에서 401, 사용자 도메인에서 404여야 한다. `GET /api/users/me/profile`은 사용자 도메인에서 401, 관리자 도메인에서 404여야 한다. `/api/users` 전체를 관리자 경로로 지정하면 회원 로그인과 프로필도 차단되므로 정확한 경로만 분리한다.

관리자 Worker는 `/api` 아래의 관리자 인증·계정·상품·상품 분류 및 브랜드·관심사 변경 요청과 두 상태 검사를 허용한다. [관리자 Swagger](https://cosmetic-admin-api.meonjaldan.workers.dev/docs)와 화면에 필요한 정적 파일, `/docs-json` 및 `/docs-yaml`은 GET·HEAD로 공개한다. 문서에서 관리자 API를 실행할 때도 기존 세션과 CSRF 검증을 적용한다. Swagger UI 업그레이드 시 정적 파일 경로를 Worker 허용 목록과 대조한다. 사용자 Worker는 관리자 경로를 차단한다. 두 주소에서 각각 `/health/liveness`와 `/health/readiness`를 확인한다. 인증이 없는 관리자 정보 요청은 401, 교차 요청은 원본 서버에 도달하지 않고 404가 나와야 한다.

### 운영 검증과 복구

운영 상태만 점검할 때는 재배포 없이 저장소 루트에서 다음 명령을 실행한다.

```sh
bash tools/scripts/deploy/verify-worker.sh user https://cosmetic-user-api.meonjaldan.workers.dev
bash tools/scripts/deploy/verify-worker.sh admin https://cosmetic-admin-api.meonjaldan.workers.dev
```

- 한쪽 Worker에 문제가 있으면 해당 Worker의 API 경로와 호환되는 직전 정상 버전을 복원하고 위 검사를 반복한다. 공통 라우팅 코드 변경 시 양쪽을 확인한다.
- 양쪽 모두 연결에 실패하면 공유 터널의 연결 상태와 각 VPC 서비스의 대상 호스트·포트를 확인한다.
- API 경로나 세션 쿠키 경로가 변경된 배포를 되돌릴 때는 웹·Worker·API의 호환 버전을 함께 복구한다. 관리자 웹에서 로그인, `GET /api/auth/me`, 로그아웃을 확인하고 사용자 웹에서 브랜드 목록을 확인한다.

[설계 결정](adr/0005-api-workers.md)

## 백엔드 자동 배포

1. main 대상 PR과 main push는 Backend CI에서 두 API의 테스트, OpenAPI 계약과 컨테이너를 검증한다. PR에서는 이미지를 게시하거나 배포하지 않는다.
2. main push에서 두 ARM64 이미지의 GHCR 게시까지 성공하면 Backend CD가 실행된다. 같은 저장소의 최신 main 실행인지 확인하고 그 실행의 이미지 다이제스트만 사용한다. Tailscale과 SSH를 통해 관리자와 사용자 API를 맥에 순차 배포한다.
3. 둘 다 성공하면 GitHub 호스팅 러너에서 `verify-external` 두 작업을 병렬 실행한다. [공개 주소 검사](../tools/scripts/deploy/verify-worker.sh)는 서비스 헤더와 상태, 준비 응답의 `X-Cosmetic-Revision`과 CI 커밋 일치, 브랜드 조회 200, 비로그인 관리자 조회 401, 교차 접근 404를 확인한다. 두 도메인의 OpenAPI와 정적 파일을 조회하고 [Chrome 검사](../tools/scripts/deploy/verify-swagger.mjs)로 Swagger 제목과 모든 문서 경로가 표시되는지 확인한다.
4. 서비스별로 10초 간격으로 최대 3회 검증한다. 계속 실패하면 Backend CD가 실패한다. 배포한 이미지는 유지하고 실패한 작업 로그에서 경로와 커밋을 확인한 뒤 Worker, Tunnel과 맥 상태를 확인한다. 수동 CI는 자동 배포로 이어지지 않는다. 수동 CD는 선택한 API만 배포하고 위의 두 서비스 검증은 생략한다.

## GitHub Actions에서 수동 배포

GitHub의 **Actions → Run workflow**에서 각 워크플로를 직접 실행한다. 프로덕션 배포는 `main`에서 실행한다.

| 워크플로        | 실행 내용                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend CI** | `user`, `admin`, `mobile` 중 선택한 앱과 공통 패키지를 검증한다.                                                                      |
| **Frontend CD** | 배포할 `user`, `admin`을 선택한다. 현재 `main` 커밋에서 선택한 앱 검사를 통과한 **Frontend CI** 실행 ID를 입력하면 Vercel에 배포한다. |
| **Backend CI**  | 백엔드와 OpenAPI 계약을 검증한다. `main`에서 성공하면 ARM64 이미지를 GHCR에 발행한다.                                                 |
| **Backend CD**  | 이미지를 발행한 **Backend CI** 실행 ID를 입력하면 맥 Docker Desktop에 배포한다.                                                       |

Backend CI와 Backend CD에서 `user-api`와 `admin-api` 체크박스로 실행할 모듈을 하나 이상 선택한다. 기본값은 `user-api`만 선택된 상태다. 공통 테스트와 통합 OpenAPI 검사는 항상 실행한다. CD에서 선택한 모듈의 이미지가 해당 CI 실행에 없으면 교체 전에 실패한다. 두 모듈을 모두 선택하면 관리자, 사용자 순서로 배포하며 복구도 모듈 단위로 진행한다. 두 서비스는 PostgreSQL을 공유하므로 이전 버전과 호환되는 마이그레이션을 작성한다.

관리자 인증에는 PostgreSQL 세션을 사용한다. 기존 공용 관리자 키는 사용하지 않는다.

### 백엔드 이미지 빌드

로컬에서 `docker compose -f infra/compose.yaml build user-api admin-api`를 실행하면 Docker가 소스에서 Nx 빌드를 수행한다. CI에서는 `verify`가 만든 `apps/backend/dist/<target>`를 BuildKit의 `backend-dist` 컨텍스트로 전달해 같은 코드를 다시 컴파일하지 않는다. PostgreSQL 마이그레이션과 API 검증을 통과하면 `main`에서만 같은 실행의 빌드 결과를 ARM64 러너로 전달한다. 발행한 이미지는 다이제스트로 다시 받아 헬스 체크를 통과해야 CD에서 사용할 수 있다.

실행 이미지는 Node.js 24 Slim에 백엔드 운영 의존성, 빌드 결과, 마이그레이션 SQL·메타데이터와 실행기를 담는다. 새 런타임 패키지는 `apps/package.json`과 `apps/backend/package.json`에 함께 선언하고 잠금 파일을 갱신한다. CI와 CD 실행 방법은 위 표와 같다.

### 인앱 알림 설정 이관

0015 마이그레이션은 기존 회원의 설정을 생성한다. 구버전 user-api가 마이그레이션 이후에도 잠시 가입을 처리할 수 있다. 새 user-api로 교체한 후 아래 SQL로 빠진 회원만 보정하고 결과가 0인지 확인한다. 구버전으로 롤백했다가 다시 배포하는 경우도 같다. 사용자 웹은 새 API 준비 후 배포한다.

```sql
INSERT INTO notification_settings (user_id)
SELECT u.id FROM users u LEFT JOIN notification_settings s ON s.user_id = u.id
WHERE s.user_id IS NULL ON CONFLICT (user_id) DO NOTHING;

SELECT count(*) AS missing_settings
FROM users u LEFT JOIN notification_settings s ON s.user_id = u.id
WHERE s.user_id IS NULL;
```

### Slack 운영 알림

Backend CD에서는 저장소 Actions Secrets에 `SLACK_NOTIFICATION_BOT_TOKEN`과 `SLACK_ALERT_CHANNEL_ID`를 각각 원문으로 등록한다. 두 값은 `BACKEND_ENV`에서 제외한다. 두 API가 같은 채널을 사용하며 배포 시 `SERVICE_NAME`을 대상 API 이름으로 지정한다. 두 값이 모두 없으면 알림을 끄고, 한 값만 있거나 형식이 잘못되면 배포를 중단한다. [봇 설정 및 알림 정책](../apps/backend/docs/setup.md#slack-운영-알림)을 참고한다.

### 로그 저장소

저장소 Actions Secret `LOG_INGEST_AUTH`에 쓰기 전용 계정을 `계정:비밀번호` 원문으로 등록하면 두 API가 `https://logs.meonjal.app/api/v1/ingest`로 로그를 보낸다. 이 주소는 쓰기 경로만 공개한다. Secret이 없으면 전송을 끄고, 형식이 잘못되면 배포를 중단한다. [저장 항목과 장애 시 동작](../apps/backend/docs/setup.md#로그-저장소-전송)을 참고한다.

### 에러 저장소

저장소 Actions Secret `SENTRY_DSN`을 등록하면 두 API의 서버 오류를 `errors.meonjal.app`으로 보낸다. 이 주소는 수신 경로만 공개한다. Secret이 없으면 전송을 끄고, 형식이 잘못되면 배포를 중단한다. [전송 항목과 이슈 묶음 기준](../apps/backend/docs/setup.md#에러-저장소-전송)을 참고한다.

### 맥 백엔드 배포

**헬스 체크 경로 전환 시** 첫 배포 전에 아래 설치 절차에 따라 맥의 고정 수신기 파일 중 `infra/compose.yaml`과 `tools/scripts/deploy/deploy-onprem.sh`를 함께 갱신한다. 새 이미지에 기존 수신기를 사용하면 배포 검증이 실패한다. 새 수신기는 배포 실패 시 직전 컨테이너의 헬스 체크 설정을 확인하고, 구버전으로 복구할 때만 기존 경로를 사용한다.

GitHub 호스팅 러너가 Tailscale을 통해 맥의 SSH에 접속한다. 선택한 CI의 이미지 다이제스트를 내려받아 다음 순서로 배포한다.

1. 일회성 컨테이너가 같은 이미지의 `apps/backend/db/migrations`와 DB 이력을 대조한다. 맥의 `~/.config/cosmetic-onprem/postgres-password`를 표준 입력으로 전달하며 GitHub Secrets나 WAS에 관리자 비밀번호를 넣지 않는다.
2. `cosmetic_adm`으로 미적용 SQL을 트랜잭션 안에서 실행한다. 적용 이력 불일치, 동시 실행 잠금 실패 또는 SQL 오류가 발생하면 기존 WAS를 교체하지 않는다.
3. 성공하면 `cosmetic_svc`로 새 WAS를 시작하고 해당 서비스의 `/health/readiness`와 서비스 헤더를 확인한다. 실행 중인 컨테이너의 이미지 ID를 배포 대상과 대조하고 `BUILD_REVISION`을 컨테이너 내부에서 확인한다. 검증 실패 시 이전 WAS로 복구하지만 이미 커밋한 DB 변경은 유지된다. 기존 WAS와 호환되는 변경부터 배포하고 열 삭제 같은 작업은 이후 릴리스로 분리한다.

`BACKEND_ENV`의 DB 설정은 `PGHOST=postgres`, `PGPORT=5432`, `PGDATABASE=cosmetic`, `PGUSER=cosmetic_svc`를 사용한다. 앱 계정의 `PGPASSWORD`는 배포 시 Docker Secret으로 전달한다. DB 연결 URL과 마이그레이션 계정은 포함하지 않는다. 마이그레이션 실행기가 포함된 이미지부터 배포할 수 있다.

- 맥에서 원격 로그인과 Docker Desktop을 켜고 Docker Desktop 사용자의 `~/.ssh/cosmetic-release-v1/` 아래에 검토한 `infra/compose.yaml`, `infra/compose.deploy.yaml`, `tools/scripts/deploy/{backend-env,deploy-onprem,receive-cosmetic-ssh}.sh`를 원래 상대 경로대로 설치한다. 기존 설치를 갱신할 때는 두 Compose 파일과 수신기 스크립트를 한 세트로 준비하고 배포가 진행되지 않을 때 함께 교체한다. 이 파일은 CD에서 덮어쓰지 않으며 변경 시 관리자가 다시 설치한다.
- `authorized_keys`의 Cosmetic 전용 공개 키 앞에 `from="100.64.0.0/10",restrict,command="/bin/bash ~/.ssh/cosmetic-release-v1/tools/scripts/deploy/receive-cosmetic-ssh.sh"`를 지정한다. 기존 설치에서 경로를 변경할 때는 새 파일을 먼저 배치하고 강제 명령의 경로도 함께 갱신한 뒤 `cosmetic-check-v1` 응답을 확인한다. 동일한 키에 대한 기존 무제한 항목을 남기지 않는다. 다른 저장소의 키를 공유하지 않는다.
- 러너는 `cosmetic-check-v1` 응답을 확인한 뒤 `cosmetic-deploy-v1`으로 이미지 다이제스트와 인증·환경 데이터를 전달한다. 수신기는 고정된 Cosmetic GHCR 경로만 허용하고 임의 명령과 원격 Compose 파일을 받지 않는다. 검증 포트는 서비스별로 고정한다.
- Tailscale OAuth 클라이언트에 tag:cosmetic-ci로 임시 기기를 등록할 권한을 주고 이 태그에서 배포 맥의 TCP 22번으로 접근을 허용한다.
- Actions Variables에 TS_OAUTH_CLIENT_ID, COSMETIC_SSH_HOST (사용자@MagicDNS이름), COSMETIC_SSH_KNOWN_HOSTS (맥에서 지문을 확인한 호스트 키)를 등록한다. Secrets에 TS_OAUTH_SECRET과 COSMETIC_SSH_KEY를 넣는다.

### 백엔드 환경변수

운영 맥의 인증 정보는 최초 설치 시 생성한다. 앱 전용 파일은 한 줄에 하나씩 따옴표 없이 KEY=value 형식으로 작성한다. PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD가 필수이며 PGUSER는 cosmetic_svc를 사용한다. 관리자 계정은 맥에서만 관리한다.

```sh
base64 < .env.backend | tr -d '\n' | gh secret set BACKEND_ENV -R meonjal/29th-Team-MEONJALDAN-cosmetic
```

Backend CD에 배포할 이미지의 성공한 CI 실행 ID를 입력한다. SSH로 전송한 값을 맥에서 디코딩한다. 앱 비밀번호는 Compose secret으로, 나머지 값은 env_file의 raw 형식으로 전달한다. 준비 상태 검사를 통과하면 맥의 ~/.config/cosmetic-onprem/<target>.env에 권한 600으로 저장한다. 실패하면 직전 설정과 이미지 복구를 시도한다. 환경 파일은 별도로 보관한다. 비밀번호 변경 시 PostgreSQL 계정과 맥의 postgres-service-password도 동기화해야 한다.

## Vercel 배포

`user`와 `admin`은 Vercel 프로젝트를 하나씩 둔다. 각 프로젝트의 **Settings → Build and Deployment → Root Directory**를 `apps/web/user`, `apps/web/admin`으로 지정한다. 빌드 시 상위 워크스페이스 파일을 포함하도록 설정한다. 빌드 명령은 앱 폴더의 `vercel.json`이 정한다. `pnpm nx build <앱>`으로 빌드해야 `apps/shared/api-client` 같은 의존 패키지가 먼저 빌드된다. 앱 폴더에서 `next build`만 실행하면 타입 검사에서 실패한다.

Vercel 프로젝트의 Git 연동은 연결해 둔다. 앱별 `vercel.json`의 `git.deploymentEnabled` 설정이 PR과 푸시에서 자동 배포를 막는다. GitHub 저장소의 **Settings → Secrets and variables → Actions**에 다음 값을 등록한다.

| 종류     | 이름                      | 값                                       |
| -------- | ------------------------- | ---------------------------------------- |
| Secret   | `VERCEL_TOKEN`            | 두 Vercel 프로젝트에 배포할 수 있는 토큰 |
| Variable | `VERCEL_ORG_ID`           | 두 프로젝트를 소유한 Vercel 팀 ID        |
| Variable | `VERCEL_USER_PROJECT_ID`  | 사용자 웹 Vercel 프로젝트 ID             |
| Variable | `VERCEL_ADMIN_PROJECT_ID` | 운영자 웹 Vercel 프로젝트 ID             |
| Variable | `COSMETIC_USER_API_URL`   | 사용자 Worker HTTPS 주소                 |
| Variable | `COSMETIC_ADMIN_API_URL`  | 관리자 Worker HTTPS 주소                 |

Frontend CD는 브라우저가 같은 Vercel 도메인의 `/api`를 사용하도록 빌드하고, 각 프로젝트의 `COSMETIC_BACKEND_URL`에 해당 Worker 주소를 설정한다. 사용자 웹의 카카오 인증 프록시도 같은 주소를 사용하도록 `API_ORIGIN`을 함께 설정한다. 주소에는 경로와 끝 슬래시를 붙이지 않는다.

## 0016 참조 무결성 전환

[ADR 0004](adr/0004-referential-integrity.md) · [관계별 정책](superpowers/specs/2026-12-18-backend-referential-integrity-design.md)

기존 운영 DB의 0015 → 0016 전환은 두 API가 함께 쓰는 DB의 점검 작업이다. 빈 DB는 일반 설치를 사용한다. 앱용 역할을 먼저 생성하는 표준 부트스트랩을 사용한다. 운영에는 로컬용 Drizzle 직접 실행 명령을 사용하지 않는다.

1. 먼저 0015까지 포함하고 애플리케이션 검증을 적용한 버전(이 브랜치의 `6c2c3c4`에 해당)을 별도 릴리스로 양쪽에 배포한다. 신규 앱 이미지와 이전 검증 이미지, 백업 및 복원 경로를 확보한다. 구버전 배치·직접 SQL 쓰기도 확인한다.
2. 트래픽을 차단하고 배치와 양 API를 정지해 기존 쓰기를 소진한다. 최종 백업을 받고 DB 연결 환경 변수 PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD를 명시한 관리 셸에서 apps 기준 `pnpm nx run backend:db-audit`를 실행한다. 검사 실패 또는 위반이 있으면 중단한다. 임의 순서 이관은 격리 DB에서만 수행하고 원본과 건수를 대조한다.
3. DB 관리자가 점검 상태를 확인한 뒤 `ALTER DATABASE cosmetic SET cosmetic.logical_references = '0016-ready'`로 이번 전환을 허용한다. 두 모듈을 지정해 Backend CD를 실행한다. 기존 DB의 이미지 실행기는 0015 이력, 확인값, 서비스 DB 연결 0개, 40개 감사 결과를 확인한다. SQL은 기존 36개 정의가 다르거나 회원 설정이 누락되면 중단한다. 성공·실패 모두 `ALTER DATABASE cosmetic RESET cosmetic.logical_references`로 확인값을 제거한다. 확인값만으로 재접속을 차단할 수 없으므로 전환 중 쓰기를 재개하지 않는다.
4. 양 API 준비 상태, 실제 버전, public FK 0개와 감사 위반 0건을 확인한 후 트래픽을 재개한다. 앱 역할은 오프라인 삭제 전용 부모의 DELETE 및 부모 ID 변경 권한이 없어야 한다. 사용자 API는 production 시작 시와 이후 24시간마다 검사한다. 기존 Slack 설정이 있으면 오류가 전달된다. 정지 중에는 검사도 멈추므로 마지막 성공 로그가 24시간을 넘으면 수동으로 확인한다.
5. 실패 시 쓰기를 중단한 채 이력을 확인한다. 0016이 커밋됐으면 0015 검증 버전의 WAS만 복구 가능하다. 이전 이미지의 마이그레이션 실행기는 미래 이력을 거절한다. 그보다 오래된 서버가 필요하면 감사 통과 후 apps에서 `node backend/db/maintenance.mjs restore-sql`로 복원 SQL을 출력해 검토하고 새 Drizzle 복구 마이그레이션과 스키마에 반영한다. 적용 후 36개 제약 검증과 애플리케이션 호환성을 확인한다. 이전 이력이나 체크섬을 편집하지 않는다.

물리 삭제는 점검 중 백업을 확인한 별도 관리 계정으로만 실행한다. apps에서 `OFFLINE_DATABASE="$PGDATABASE" node backend/db/maintenance.mjs remove <부모 테이블명> <UUID>`를 사용한다. 부모 1건과 허용된 자식만 삭제하며, 차단 참조가 있으면 전부 보존한다. 삭제 전후 감사를 실행한다. 이상 데이터는 원본 복원 또는 검토된 재매핑 후 다시 검사한다.
