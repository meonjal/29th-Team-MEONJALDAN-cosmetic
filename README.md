# Cosmetic

사용자 웹, 관리자 웹, 모바일 WebView, NestJS 백엔드를 함께 관리하는 Nx + pnpm 모노레포다.

[문서 안내](docs/README.md) · [협업 절차](docs/contributing.md) · [작업 지침](AGENTS.md) · [저장소 구조](docs/adr/0001-repo-structure.md)

## 시작하기

저장소 루트에서 실행한다.

```sh
nvm use            # Node 24
corepack enable    # pnpm (package.json의 packageManager 버전)
pnpm install
```

백엔드를 처음 실행할 때는 [PostgreSQL 설정과 마이그레이션](apps/backend/docs/setup.md)을 먼저 확인한다. [소셜 로그인 연동](apps/web/user/AGENTS.md#카카오-로그인과-세션)과 파일 업로드에는 [인증 설정](apps/backend/docs/authentication.md)과 [저장소 설정](apps/backend/docs/storage.md)이 필요하다.

## 실행

| 명령                    | 내용                                                                   |
| ----------------------- | ---------------------------------------------------------------------- |
| `pnpm nx serve backend` | API 서버 http://localhost:3000/api, Swagger http://localhost:3000/docs |
| `pnpm nx dev user`      | 사용자 웹 http://localhost:4200                                        |
| `pnpm nx dev admin`     | 운영자 웹 http://localhost:4300                                        |
| `pnpm nx start mobile`  | Expo 개발 서버 (WebView가 user 웹을 연다)                              |

## 개발과 운영

| 작업           | 참고 문서                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 기능 이해      | [요구사항](docs/README.md#기능별-요구사항) · [용어 사전](docs/glossary.md)                                                                                                            |
| 웹·모바일 연동 | [API 클라이언트](apps/shared/api-client/README.md) · [브리지 메시지 규격](apps/shared/native-bridge/README.md)                                                                        |
| API 확인       | [API 공통 규약](docs/api-conventions.md) · [OpenAPI](apps/backend/openapi.json) · [로컬 Swagger](http://localhost:3000/docs)                                                          |
| 백엔드 개발    | [아키텍처](apps/backend/docs/architecture.md) · [코드 작성 기준](apps/backend/docs/coding-conventions.md)                                                                             |
| 배포           | [GitHub Actions 수동 실행](docs/deployment.md#github-actions에서-수동-배포) · [Docker Desktop](docs/deployment.md#docker-desktop에서-실행) · [Vercel](docs/deployment.md#vercel-배포) |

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
