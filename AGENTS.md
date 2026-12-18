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

- pnpm과 Nx 명령은 `apps/`에서 실행한다. Git, Docker와 `tools/scripts/` 명령은 저장소 루트에서 실행한다. 의존성은 `apps/`에서 `pnpm add -w`로 추가하고, 앱이 쓰는 워크스페이스 패키지는 앱 package.json에 `workspace:*`로 선언한다.
- 작업을 마치면 `pnpm check`(`nx affected -t lint typecheck test`)를 통과시킨다. 실패를 남긴 채 끝내지 않는다.
- 경계 규칙(`@nx/enforce-module-boundaries`, `app-boundaries/no-restricted-paths`)을 끄거나 우회하지 않는다. 걸리면 코드 위치를 옮긴다.
- 생성물(`apps/backend/openapi.json`, `apps/shared/api-client/src/generated`)은 직접 고치지 않는다. 백엔드를 바꾼 뒤 `pnpm api:generate`로 다시 만들고 결과를 함께 커밋한다. Claude Code는 `.claude/settings.json`에서 편집이 막혀 있다.
- 백엔드 DB 변경 시 `apps/backend/db/migrations/`과 Drizzle 테이블 정의를 함께 확인한다. `pnpm nx run backend:lint-sql`로 Squawk를 실행하고 Docker에서 `pnpm nx e2e backend`로 검증한다.
- 새 참조 관계는 [ADR 0004](docs/adr/0004-referential-integrity.md)에 따라 쓰기 검증과 삭제 검사, 무결성 감사 및 경합 테스트를 함께 추가한다.
- 새 앱·패키지는 Nx 생성기(`pnpm nx g ...`)로 만들고 `scope:*`, `type:*` 태그를 붙인다. 실제로 필요해지기 전에는 만들지 않는다.
- 커밋·푸시 시 [Lefthook](lefthook.yml) 검사를 `--no-verify`로 건너뛰지 않는다.
- 비밀 값은 커밋하지 않는다. 앱별 `.env.example`에 키 이름만 둔다.
- 배포용 SSH 키는 Cosmetic 전용 강제 명령으로 제한하고, 맥에 설치되는 수신기 변경 시 `bash tools/scripts/deploy/test-cosmetic-ssh.sh`를 실행한다. 백엔드 Docker Desktop 배포와 터널 확인은 [Docker 실행 절차](docs/deployment.md#docker-desktop에서-실행)를 따른다.
- main push의 Backend CI가 성공하면 두 API를 맥에 자동 배포하고 외부 서비스와 Swagger를 검증한다. PR과 수동 CI는 자동 배포하지 않는다. Vercel과 선택한 API의 수동 배포도 지원한다. 실행 방법은 [수동 배포 절차](docs/deployment.md#github-actions에서-수동-배포)를 따른다.
- API Worker 배포는 [서비스별 Worker 배포 절차](docs/deployment.md#api-worker-배포)를 따른다.

## 문서

- 기능 변경 전 [문서 안내](docs/README.md)에서 관련 요구사항과 공통 규칙을 읽는다. 정책이 바뀌면 요구사항과 시나리오 테스트를 함께 수정한다. API 경로와 DTO는 요구사항에 복제하지 않는다.
- API 연동 시 OpenAPI의 operationId로 생성 함수를 찾는다. 계약 변경은 [백엔드 지침](apps/backend/AGENTS.md)을 따르고 생성 후 `pnpm api:check`를 실행한다.
- 여러 앱이 공유하는 문서는 루트 `docs/`에, 앱 전용 설계·개발·운영 지침은 해당 앱의 `docs/`에 둔다. [문서 안내](docs/README.md)와 앱별 AGENTS.md에서 연결한다.
- 구조·명령·규칙을 바꾸면 관련 문서를 **같은 PR에서** 고친다. 저장소 전체에 영향을 주는 결정은 [ADR](docs/adr/)에 남긴다.
- `pnpm docs:check`가 깨진 링크, 레포 구성 표 누락, CLAUDE.md 링크, ADR 목록을 검사한다. 커밋 hook과 CI에서도 돈다.
- 매주 doc-gardening 워크플로가 코드와 어긋난 문서를 찾아 PR을 연다(API 키가 설정된 경우).

## 테스트

- 단위 테스트는 대상 파일 옆에 둔다. 프론트·패키지는 `*.test.ts(x)`, 백엔드는 `*.spec.ts`.
- 로직을 바꾸면 같은 폴더의 테스트를 추가·수정한다. 버그 수정은 재현 테스트부터 작성한다.
- 커버리지 수치를 목표로 테스트를 늘리지 않는다. 기준은 각 앱 AGENTS.md를 따른다.

## 협업

GitHub 이슈에 기능별 PR을 하나 이상 연결한다. 각 브랜치는 최신 `main`에서 분기하고 완료 조건을 모두 충족할 때 이슈를 닫는다. 병합 후 남은 작업이 없으면 로컬과 원격의 작업 브랜치를 삭제한다. 커밋은 Conventional Commits를 따르고 scope는 프로젝트 이름으로 한다. [이슈·브랜치·PR 절차](docs/contributing.md)와 [PR 템플릿](.github/pull_request_template.md)을 따른다.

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
