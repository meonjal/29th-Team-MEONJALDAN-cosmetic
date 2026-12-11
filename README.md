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

- **Frontend CI**는 `all`, `user`, `admin`, `mobile` 중 하나를 선택한다. 레포 공통 검사와 선택한 앱의 검사가 병렬로 실행된다. `main`에서는 공통 검사와 해당 앱 검사가 성공한 사용자 웹 또는 운영자 웹의 `linux/arm64` 이미지를 GHCR에 발행한다.
- **Backend CI**는 API 서버 검사와 OpenAPI 생성물 검사를 병렬로 실행한다. `main`에서 두 검사가 성공하면 `linux/arm64` 백엔드 이미지를 GHCR에 발행한다.

**Deploy Frontend**에서 `user` 또는 `admin`과 해당 이미지를 발행한 **Frontend CI** 실행 ID를 입력한다. **Deploy Backend**에는 **Backend CI** 실행 ID를 입력한다. 맥의 러너가 CI의 이미지 다이제스트를 받아 선택한 서비스만 업데이트하며 운영 중인 Compose 프로젝트를 사용한다. 운영자 웹은 첫 배포 때 컨테이너가 추가된다. 모든 배포에서 공개 웹과 `/api/health`를 검사하고, 운영자 웹 배포 때는 맥에서 운영자 웹과 API 응답도 확인한다. 배포 검증에 실패하면 이전 이미지를 복구한다. 첫 운영자 웹 배포에 실패하면 해당 컨테이너를 중지한다.

맥에서 처음 설정할 때 필요한 값과 접근 범위는 다음과 같다.

| 설정                  | 값 또는 범위                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 조직 러너 그룹        | `cosmetic-onprem`. 이 레포와 `YAPP-Github/29th-Team-MEONJALDAN-cosmetic/.github/workflows/deploy-onprem.yml@main`만 허용 |
| 그룹의 러너           | Docker Desktop을 실행하는 로그인 사용자로 설치한 macOS ARM64 러너. `docker`, `curl`, `jq` 필요                           |
| `COSMETIC_DEPLOY_DIR` | 현재 `compose.yaml`이 있는 맥의 절대 경로                                                                                |
| `COSMETIC_PUBLIC_URL` | `https://cosmetic-onprem.meonjaldan.workers.dev`                                                                         |

두 값은 레포의 **Settings → Secrets and variables → Actions → Variables**에 등록한다. 조직에서 신뢰된 `main` 워크플로에만 그룹 접근을 제한할 수 있을 때 맥의 러너를 등록한다. CI와 CD의 GHCR 권한은 `GITHUB_TOKEN`을 사용하며, Cloudflare 토큰은 기존 맥의 `.env.tunnel`에 보관한다.

## 검증

| 명령                | 내용                                  |
| ------------------- | ------------------------------------- |
| `pnpm check`        | 바뀐 프로젝트의 lint, typecheck, test |
| `pnpm e2e`          | 백엔드 E2E, 웹 E2E (Playwright)       |
| `pnpm format`       | Prettier 적용                         |
| `pnpm docs:check`   | 문서 링크·구성 표 검사                |
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
