# Cosmetic

Cosmetic은 사진과 영상으로 뷰티 경험을 기록하고 공유하는 커뮤니티입니다. 예를 들어 오늘의 메이크업 사진에 사용한 립스틱의 색상을 태그할 수 있습니다. 목록에 없는 제품은 브랜드명과 상품명을 직접 입력해 기록할 수 있습니다.

[로컬에서 시작하기](#로컬에서-시작하기) · [전체 문서](docs/README.md) · [기여 방법](docs/contributing.md)

## 주요 기능

아래는 현재 백엔드 API가 지원하는 기능입니다. 웹과 모바일에서 이용할 수 있는 화면은 개발 단계에 따라 다를 수 있습니다.

| 영역      | 기능                                                                          |
| --------- | ----------------------------------------------------------------------------- |
| 회원      | 카카오·Apple 로그인, 프로필 사진과 닉네임 편집, 관심사와 선호 브랜드 선택     |
| 게시글    | 사진·영상 첨부, 대표 미디어 지정, 등록 상품 옵션 선택과 미등록 상품 직접 입력 |
| 관리자    | 운영 계정 발급, 로그인 잠금 해제, 비밀번호 초기화                             |
| 상품 관리 | 브랜드와 관심사 관리, 계층형 분류 생성, 상품·옵션·이미지 등록                 |

## 기술 스택과 프로젝트 구조

`apps/`를 워크스페이스 루트로 사용하며 Nx와 pnpm으로 TypeScript 모노레포를 관리합니다. 모바일 앱은 사용자 웹을 WebView로 표시합니다.

| 경로                                                              | 역할과 기술                                                                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [apps/web/user](apps/web/user) · [apps/web/admin](apps/web/admin) | Next.js 사용자 웹과 관리자 웹                                                                                 |
| [apps/mobile](apps/mobile)                                        | React Native, Expo, WebView                                                                                   |
| [apps/backend](apps/backend)                                      | NestJS 사용자·관리자 API, PostgreSQL 17, Drizzle ORM                                                          |
| [apps/shared](apps/shared)                                        | [API 클라이언트](apps/shared/api-client/README.md)와 [웹·앱 메시지 규격](apps/shared/native-bridge/README.md) |
| [docs](docs/README.md)                                            | 요구사항, 도메인 용어, 설계 결정, 협업 절차                                                                   |
| [infra](infra) · [tools](tools)                                   | Docker·Cloudflare 구성과 개발·배포 스크립트                                                                   |

웹은 Vercel에 수동 배포합니다. main 병합 후 Backend CI가 통과하면 두 API를 맥 Docker Desktop에 [자동 배포](docs/deployment.md#백엔드-자동-배포)하고 외부 API와 Swagger 화면을 검증합니다. 외부 API 연결에는 Cloudflare Tunnel을, 이미지와 영상 저장에는 Cloudflare R2를 사용합니다.
사용자·관리자 API는 [별도 Cloudflare Worker](docs/deployment.md#api-worker-배포)와 관리형 터널 하나를 사용합니다. 두 API 모두 기본 경로는 `/api`입니다. 관리자 웹은 관리자 전용 도메인으로 요청을 전달합니다.

## 로컬에서 시작하기

### 1. 저장소와 의존성 준비

Git과 Node.js 24를 준비하세요. 아래 예시는 nvm과 Corepack을 사용합니다. pnpm 버전은 [apps/package.json](apps/package.json)의 `packageManager`에 지정되어 있습니다.

```sh
git clone https://github.com/meonjal/29th-Team-MEONJALDAN-cosmetic.git
cd 29th-Team-MEONJALDAN-cosmetic/apps
nvm use
corepack enable
pnpm install --frozen-lockfile
```

### 2. 백엔드와 데이터베이스 설정

1. PostgreSQL 17과 미디어 검증에 쓰는 `ffmpeg`, `ffprobe`를 준비하세요.
2. [환경 변수 예시](apps/backend/.env.example)를 참고해 `apps/backend/.env.local`에 로컬 DB 접속 정보를 입력하세요.
3. [마이그레이션 안내](apps/backend/docs/setup.md#postgresql-17-마이그레이션)에 따라 로컬 DB에 스키마를 적용하고 백엔드를 시작하세요. 이미 실행했다면 다음 단계에서 웹만 추가로 실행하면 됩니다.

소셜 로그인이나 관리자 계정이 필요하면 [인증 설정과 관리자 계정 발급](apps/backend/docs/authentication.md)을, 실제 파일을 업로드하려면 [저장소 설정](apps/backend/docs/storage.md)을 확인하세요.

### 3. 앱 실행 및 확인

`apps/`에서 필요한 앱을 각각 별도 터미널로 실행하세요. 로컬 백엔드 한 개로 사용자와 관리자 API를 모두 사용할 수 있습니다.

| 앱        | 실행 명령               | 확인할 곳                                                                                         |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| 백엔드    | `pnpm nx serve backend` | [Swagger UI](http://localhost:3000/docs) · [DB 준비 상태](http://localhost:3000/health/readiness) |
| 사용자 웹 | `pnpm nx dev user`      | [localhost:4200](http://localhost:4200)                                                           |
| 관리자 웹 | `pnpm nx dev admin`     | [localhost:4300](http://localhost:4300)                                                           |
| 모바일    | `pnpm nx start mobile`  | 사용자 웹을 먼저 실행한 뒤 [Expo 실행 안내](apps/mobile/AGENTS.md#실행테스트) 확인                |

처음에는 DB 준비 상태에서 `{"status":"ok"}`가 반환되는지 확인하세요. Swagger UI에서 공개 관심사 목록을 조회하면 로그인 없이 초기 데이터까지 확인할 수 있습니다.

## 테스트

| 명령                           | 검사 범위                                                       |
| ------------------------------ | --------------------------------------------------------------- |
| `pnpm check`                   | 변경의 영향을 받는 프로젝트의 린트·타입 검사·테스트             |
| `pnpm test`                    | 전체 프로젝트 단위 테스트                                       |
| `pnpm e2e`                     | 백엔드와 웹 E2E 테스트. Docker와 Playwright 브라우저 필요       |
| `pnpm nx run backend:db-audit` | [DB 참조 무결성 검사](docs/deployment.md#0016-참조-무결성-전환) |

## 문서와 기여

- [문서 안내](docs/README.md)에서 기능별 요구사항과 개발 문서를 찾을 수 있습니다.
- API를 연동할 때는 [API 공통 규약](docs/api-conventions.md)과 [OpenAPI 명세](apps/backend/openapi.json)를 함께 확인하세요.
- 먼저 GitHub 이슈를 만들거나 기존 이슈를 확인하고 기능별 PR을 연결하세요. 자세한 방법은 [이슈·브랜치·PR 절차](docs/contributing.md)를 확인하세요. 병합 후 남은 작업이 없으면 로컬과 원격의 작업 브랜치를 삭제하세요. 배포는 [운영 가이드](docs/deployment.md)를 따릅니다.

## 라이선스

현재 저장소에는 프로젝트 라이선스가 명시되어 있지 않습니다.
