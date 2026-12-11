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

## 검증

| 명령                | 내용                                  |
| ------------------- | ------------------------------------- |
| `pnpm check`        | 바뀐 프로젝트의 lint, typecheck, test |
| `pnpm e2e`          | 백엔드 E2E, 웹 E2E (Playwright)       |
| `pnpm format`       | Prettier 적용                         |
| `pnpm docs:check`   | 문서 링크·구성 표 검사                |
| `pnpm api:generate` | 백엔드 OpenAPI → api-client 재생성    |
| `pnpm graph`        | 프로젝트 의존 관계 보기               |
