# AGENTS.md

이 레포에서 작업하는 모든 AI 에이전트와 사람이 따르는 공통 규칙이다.
CLAUDE.md는 이 파일의 심볼릭 링크이고, Gemini CLI는 `.gemini/settings.json`에서 이 파일을 읽는다.
앱별 규칙은 각 앱 폴더의 AGENTS.md에 있다. 해당 폴더에서 작업할 때 함께 읽는다.

## 레포 구성

| 경로                        | 역할                                                | 태그                        |
| --------------------------- | --------------------------------------------------- | --------------------------- |
| `apps/web/user`             | 사용자 웹 (Next.js). mobile WebView 안에서도 열린다 | `scope:user`, `type:app`    |
| `apps/web/admin`            | 운영자 웹 (Next.js)                                 | `scope:admin`, `type:app`   |
| `apps/mobile`               | Expo WebView 셸                                     | `scope:mobile`, `type:app`  |
| `apps/backend`              | API 서버 (NestJS)                                   | `scope:backend`, `type:app` |
| `apps/web/*-e2e`            | 웹 E2E (Playwright)                                 | `type:e2e`                  |
| `apps/shared/api-client`    | OpenAPI에서 생성한 타입·React Query 훅·MSW 목       | `type:api-client`           |
| `apps/shared/native-bridge` | 웹 ↔ 앱 메시지 규격                                 | `type:bridge`               |

결정 배경과 태그 규칙 전문은 [docs/adr/0001-repo-structure.md](docs/adr/0001-repo-structure.md)에 있다.

## 반드시 지킬 것

- 명령은 `pnpm nx ...`로 실행한다. 의존성은 루트에서 `pnpm add -w`로 추가하고, 앱이 쓰는 워크스페이스 패키지는 앱 package.json에 `workspace:*`로 선언한다.
- 작업을 마치면 `pnpm check`(`nx affected -t lint typecheck test`)를 통과시킨다. 실패를 남긴 채 끝내지 않는다.
- 경계 규칙(`@nx/enforce-module-boundaries`, `app-boundaries/no-restricted-paths`)을 끄거나 우회하지 않는다. 걸리면 코드 위치를 옮긴다.
- 생성물(`apps/backend/openapi.json`, `apps/shared/api-client/src/generated`)은 직접 고치지 않는다. 백엔드를 바꾼 뒤 `pnpm api:generate`로 다시 만들고 결과를 함께 커밋한다. Claude Code는 `.claude/settings.json`에서 편집이 막혀 있다.
- 백엔드 DB 변경 시 `apps/backend/db/migrations/`과 Drizzle 테이블 정의를 함께 확인한다. `pnpm nx run backend:lint-sql`로 Squawk를 실행하고 Docker에서 `pnpm nx e2e backend`로 검증한다.
- 새 앱·패키지는 Nx 생성기(`pnpm nx g ...`)로 만들고 `scope:*`, `type:*` 태그를 붙인다. 실제로 필요해지기 전에는 만들지 않는다.
- 커밋·푸시할 때 git hook(lefthook)이 린트 자동 수정, 포맷, 문서 검사(커밋)와 affected 검사(푸시)를 실행한다. `--no-verify`로 건너뛰지 않는다.
- 비밀 값은 커밋하지 않는다. 앱별 `.env.example`에 키 이름만 둔다.
- 배포용 SSH 키는 Cosmetic 전용 강제 명령으로 제한하고, 맥에 설치되는 수신기 변경 시 `bash tools/scripts/test-cosmetic-ssh.sh`를 실행한다. 백엔드 Docker Desktop 배포와 터널 확인은 [README의 Docker 실행 절차](README.md#docker-desktop에서-실행)를 따른다.
- GitHub Actions에서 선택한 웹 앱은 Vercel로, 백엔드는 맥 Docker Desktop으로 수동 배포한다. 실행 방법은 [README의 수동 배포 절차](README.md#github-actions에서-수동-배포)를 따른다.

## 문서

- 아키텍처와 코드 작성 기준은 루트 `docs/` 아래에 모은다. 앱별 AGENTS.md는 작업 진입점으로 유지하고 해당 문서를 연결한다.
- 구조·명령·규칙을 바꾸면 관련 AGENTS.md·README·ADR을 **같은 PR에서** 고친다.
- `pnpm docs:check`가 깨진 링크, 레포 구성 표 누락, CLAUDE.md 링크, ADR 목록을 검사한다. 커밋 hook과 CI에서도 돈다.
- 매주 doc-gardening 워크플로가 코드와 어긋난 문서를 찾아 PR을 연다(API 키가 설정된 경우).

## 테스트

- 단위 테스트는 대상 파일 옆에 둔다. 프론트·패키지는 `*.test.ts(x)`, 백엔드는 `*.spec.ts`.
- 로직을 바꾸면 같은 폴더의 테스트를 추가·수정한다. 버그 수정은 재현 테스트부터 작성한다.
- 커버리지 수치를 목표로 테스트를 늘리지 않는다. 기준은 각 앱 AGENTS.md를 따른다.

## 협업

- 브랜치는 `main`에서 짧게 따고(trunk-based) PR로 합친다.
- 커밋은 Conventional Commits를 쓰고 scope는 프로젝트 이름으로 한다. 예: `feat(user): 상품 좋아요 추가`, `fix(backend): ...`
- PR은 [템플릿](.github/pull_request_template.md)을 채운다.
- 레포 전체에 영향을 주는 결정은 `docs/adr/`에 ADR로 남긴다.

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

## 백엔드 실행 모듈

기능 변경 전 [문서 안내](docs/README.md)에서 관련 요구사항, 용어, 공통 규칙을 확인한다. 사용자에게 보이는 동작이나 정책이 바뀌면 요구사항과 시나리오 테스트를 함께 수정한다. 요구사항에 엔드포인트, DTO, 상태 코드, 생성 함수 목록을 복제하지 않는다. API 연동 시 OpenAPI의 operationId로 생성 함수를 찾는다. 계약 변경 시 Controller와 DTO의 설명·예시를 갱신하고 `pnpm api:generate`, `pnpm api:check`를 실행한다. 문서 변경 시 `pnpm docs:check`를 실행한다.

운영에서는 `backend:build-user-api`와 `backend:build-admin-api`를 독립적으로 빌드하고 배포한다. 관리자 경로는 `/api/admin` 아래에만 등록한다. 공통 상태 확인 경로와 PostgreSQL 스키마를 공유한다. 로컬 통합 실행과 OpenAPI 생성에는 기존 AppModule을 사용한다. 경로 변경 시 두 실행 모듈과 통합 계약의 일치 여부를 `api-boundaries.e2e-spec.ts`에서 검증한다.
