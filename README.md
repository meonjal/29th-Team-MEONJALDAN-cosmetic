# cosmetic

Nx + pnpm 모노레포. 구조와 결정 배경은 [docs/adr/0001-repo-structure.md](docs/adr/0001-repo-structure.md), 작업 규칙은 [AGENTS.md](AGENTS.md)를 본다.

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

## Docker Desktop에서 실행

```sh
bash tools/scripts/start-postgres.sh
bash tools/scripts/connect-backend.sh
curl -fsS http://127.0.0.1:8080/api/health
```

Docker Desktop은 백엔드를 실행한다. 호스트에서는 `127.0.0.1:8080/api/health`로 상태를 확인한다. 다른 로컬 포트가 필요하면 `COSMETIC_HTTP_PORT`를 지정한다.

외부 접속을 시험할 때는 Quick Tunnel을 실행하고 로그에 표시된 `https://….trycloudflare.com`의 `/api/health`를 확인한다. 터널을 다시 만들면 주소가 바뀐다.

```sh
docker compose up -d quick-tunnel
docker compose logs -f quick-tunnel
```

외부 테스트를 끝내려면 `docker compose stop quick-tunnel`을 실행한다.

### 고정 도메인 연결

Cloudflare에 등록된 도메인에서 사용할 호스트 이름을 정한다. Cloudflare 대시보드의 **Networking → Tunnels**에서 관리형 터널을 만든 뒤, **Routes → Add route → Published application**에서 호스트 이름과 서비스 URL `http://backend:3000`을 연결한다.

터널 토큰은 레포 루트의 `.env.tunnel`에 `TUNNEL_TOKEN=값`으로 저장한다. 이 파일은 Git과 Docker 빌드 컨텍스트에서 제외된다.

백엔드가 이미 실행 중이라면 관리형 터널 컨테이너만 추가한다.

```sh
docker compose --env-file .env.tunnel up -d --no-deps --wait managed-tunnel
docker compose --env-file .env.tunnel logs managed-tunnel
```

고정 HTTPS 주소에서 `/api/health`를 확인한 뒤 임시 터널이 더 이상 필요 없으면 `docker compose stop quick-tunnel`을 실행한다.

보유한 도메인이 없다면 Cloudflare Workers의 `workers.dev` 주소를 사용할 수 있다. **Compute → VPC**에서 관리형 터널을 사용해 호스트 `backend`, HTTP 포트 `3000`인 VPC Service를 만든다. Worker에 `COSMETIC_GATEWAY` 이름으로 이 VPC Service를 바인딩하고 [프록시 코드](infra/cloudflare-worker.mjs)를 배포한다. Workers VPC는 베타 기간에 무료이며 Workers 무료 플랜의 한도가 적용된다.

## GitHub Actions에서 수동 배포

GitHub의 **Actions → Run workflow**에서 각 워크플로를 직접 실행한다. PR 생성과 브랜치 푸시로는 아래 네 워크플로가 시작되지 않는다. 프로덕션 배포는 `main`에서 실행한다.

| 워크플로        | 실행 내용                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend CI** | `user`, `admin`, `mobile` 중 선택한 앱과 공통 패키지를 검증한다.                                                                      |
| **Frontend CD** | 배포할 `user`, `admin`을 선택한다. 현재 `main` 커밋에서 선택한 앱 검사를 통과한 **Frontend CI** 실행 ID를 입력하면 Vercel에 배포한다. |
| **Backend CI**  | 백엔드와 OpenAPI 계약을 검증한다. `main`에서 성공하면 ARM64 이미지를 GHCR에 발행한다.                                                 |
| **Backend CD**  | 이미지를 발행한 **Backend CI** 실행 ID를 입력하면 맥 Docker Desktop에 배포한다.                                                       |

### 맥 백엔드 배포

GitHub 호스팅 러너가 Tailscale을 통해 맥의 SSH에 접속한다. 검증된 이미지와 Compose 설정을 적용한 뒤 공개 헬스 체크에 실패하면 이전 이미지로 돌아간다.

- 맥에서 원격 로그인과 Docker Desktop을 켜고 배포 전용 SSH 공개 키를 Docker 사용자의 authorized_keys에 등록한다.
- Tailscale OAuth 클라이언트에 tag:cosmetic-ci로 임시 기기를 등록할 권한을 주고 이 태그에서 배포 맥의 TCP 22번으로 접근을 허용한다.
- Actions Variables에 TS_OAUTH_CLIENT_ID, COSMETIC_SSH_HOST (사용자@MagicDNS이름), COSMETIC_SSH_KNOWN_HOSTS (맥에서 지문을 확인한 호스트 키), COSMETIC_PUBLIC_URL을 등록한다. Secrets에 TS_OAUTH_SECRET과 COSMETIC_SSH_KEY를 넣는다.
- 전환 시 기존 백엔드가 실행 중인 상태에서 VPC Service를 backend:3000으로 변경한다. 공개 /api/health가 성공하면 기존 gateway 컨테이너를 제거하고 새 Compose 설정을 적용한다.

### 백엔드 환경변수

운영 맥의 인증 정보는 최초 설치 시 생성한다. 앱 전용 파일은 한 줄에 하나씩 따옴표 없이 KEY=value 형식으로 작성한다. PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD가 필수이며 PGUSER는 cosmetic_svc를 사용한다. 관리자 계정은 맥에서만 관리한다.

```sh
base64 < .env.backend | tr -d '\n' | gh secret set BACKEND_ENV -R meonjal/29th-Team-MEONJALDAN-cosmetic
```

Backend CD에 배포할 이미지의 성공한 CI 실행 ID를 입력한다. SSH로 전송한 값을 맥에서 디코딩한다. 앱 비밀번호는 Compose secret으로, 나머지 값은 env_file의 raw 형식으로 전달한다. 준비 상태 검사를 통과하면 맥의 ~/.config/cosmetic-onprem/backend.env에 권한 600으로 저장한다. 실패하면 직전 설정과 이미지 복구를 시도한다. 환경 파일은 별도로 보관한다. 비밀번호 변경 시 PostgreSQL 계정과 맥의 postgres-service-password도 동기화해야 한다.

## Vercel 배포

`user`와 `admin`은 Vercel 프로젝트를 하나씩 둔다. 각 프로젝트의 **Settings → Build and Deployment → Root Directory**를 `apps/user`, `apps/admin`으로 지정한다. 빌드 명령은 앱 폴더의 `vercel.json`이 정한다. `pnpm nx build <앱>`으로 빌드해야 `packages/api-client` 같은 의존 패키지가 먼저 빌드된다. 앱 폴더에서 `next build`만 실행하면 타입 검사에서 실패한다.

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
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
