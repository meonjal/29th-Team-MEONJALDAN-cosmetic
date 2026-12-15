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

Docker Desktop을 사용하는 맥에서 초기 설정을 한 번 실행한다. Node.js 22 이상과 `docker`, `gh`, `curl`, `jq`가 필요하다. 이전 조직에서 설치했던 경우 아래 명령을 다시 실행해 새 저장소의 배포 토큰을 등록한다.

```sh
bash tools/scripts/install-onprem-deploy-agent.sh
```

- 저장소 토큰은 리소스 소유자를 `meonjal`로 지정하고 `29th-Team-MEONJALDAN-cosmetic`에 한정한 fine-grained PAT를 사용한다. `Actions: Read`, `Deployments: Read and write`가 필요하다.
- GHCR 이미지를 내려받는 계정은 `meonjal` 조직의 해당 패키지에 읽기 권한이 있어야 한다. 기존 GHCR 계정과 `read:packages` 범위의 classic PAT가 있으면 재사용한다. 토큰 파일은 맥 사용자 전용 디렉터리에 저장된다.
- GitHub 저장소 변수 `COSMETIC_PUBLIC_URL`은 `https://cosmetic-onprem.meonjaldan.workers.dev`로 설정한다. Cloudflare 토큰은 기존 맥의 `.env.tunnel`에 보관한다.

맥 사용자가 로그인하고 Docker Desktop과 관리형 터널이 켜져 있어야 한다. 게이트웨이 설정을 적용한 뒤 공개 주소에서 인증 없는 배포 요청이 HTTP 401을 반환하는지 확인한다.

```sh
docker compose up -d --no-deps --force-recreate --wait gateway
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://cosmetic-onprem.meonjaldan.workers.dev/_onprem/deployments/1
```

상태는 `launchctl print "gui/$(id -u)/com.cosmetic.onprem-deploy"`로, 로그는 `~/Library/Application Support/CosmeticDeploy/agent.log`에서 확인한다. 에이전트 스크립트를 갱신할 때는 설치 명령을 다시 실행한다.

## Vercel 배포

`user`와 `admin`은 Vercel 프로젝트를 하나씩 둔다. 각 프로젝트의 **Settings → Build and Deployment → Root Directory**를 `apps/user`, `apps/admin`으로 지정한다. 빌드 명령은 앱 폴더의 `vercel.json`이 정한다. `pnpm nx build <앱>`으로 빌드해야 `packages/api-client` 같은 의존 패키지가 먼저 빌드된다. 앱 폴더에서 `next build`만 실행하면 타입 검사에서 실패한다.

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
