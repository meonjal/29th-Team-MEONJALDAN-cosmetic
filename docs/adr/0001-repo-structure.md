# 0001. 레포 구조

- 상태: 승인
- 날짜: 2026-12-11

## 배경

cosmetic(웹 + WebView 앱)과 couple(네이티브 앱) 두 서비스를 각각 모노레포로 만든다.
팀원 대부분이 AI 에이전트로 작업하므로, 구조 규칙을 문서가 아니라 린트·CI에서 실패하는 검사로 강제하는 것을 우선했다.

## 결정

### 도구

- 모노레포: **Nx + pnpm**. 태그 기반 경계 규칙, `nx affected`, 생성기, `nx graph`를 쓰기 위해 선택했다. Turborepo는 경계 강제가 약해 제외했다.
- 린트·포맷: **ESLint + Prettier**. Nx 경계 규칙이 ESLint 플러그인이라 oxlint 단독 구성은 제외했다.
- 공유 코드 폴더 이름: `packages/`.

### 앱

- 백엔드는 `apps/backend` 하나로 둔다.
- 웹은 사용자(`apps/web/user`)와 운영자(`apps/web/admin`)를 별도 앱으로 나눈다.
- cosmetic mobile은 WebView 셸이다. 네이티브로 구현할 기능 범위는 진행하면서 정한다.

### API 계약

- 원본은 **백엔드 코드**(Nest DTO + `@nestjs/swagger`)다.
- `nx run backend:openapi` → `apps/backend/openapi.json` → `nx run api-client:generate`(orval) → `packages/api-client/src/generated`.
- 생성물은 커밋한다. PR에서 API 변경이 diff로 보이게 하기 위해서다.
- orval은 타입, React Query 훅, MSW 핸들러를 함께 만든다. MSW 핸들러는 `@cosmetic/api-client/mocks`로만 노출한다.

### 태그와 경계

| 태그                                          | 의미                       | import 가능 대상             |
| --------------------------------------------- | -------------------------- | ---------------------------- |
| `scope:user` / `admin` / `mobile` / `backend` | 앱 소속                    | 자기 scope + `scope:shared`  |
| `scope:shared`                                | 공용 패키지                | `scope:shared`               |
| `type:app`                                    | 실행 앱                    | ui, api-client, bridge, util |
| `type:ui`                                     | design-system              | util                         |
| `type:api-client`                             | 생성된 API 클라이언트      | util                         |
| `type:bridge`                                 | native-bridge              | util                         |
| `type:util`                                   | 범용 유틸 (필요할 때 생성) | util                         |
| `type:e2e`                                    | E2E 프로젝트               | 없음                         |

추가 금지: backend → ui·api-client·bridge, admin → bridge, mobile → ui.
정의 원본은 루트 `eslint.config.mjs`다.

### 백엔드 내부 구조

업무(도메인)별 모듈로 나누고 모듈 안은 헥사고날·클린 아키텍처로 구성한다.

```
src/<domain>/
├── domain/                  # 엔티티, 도메인 규칙 (프레임워크 의존 없음)
├── application/             # inbound(UseCase), outbound(Port), Service, Tx
├── web/                     # HTTP 컨트롤러, 요청·응답 DTO
├── infra-persistence/
│   ├── command/             # TypeORM 쓰기 어댑터, Entity, Mapper
│   └── query/               # Reylo 조회 어댑터, sql/*.sql
├── infra-external/          # 외부 연동이 있는 경우에만 추가
└── <domain>.module.ts
```

쓰기 트랜잭션과 화면 조회의 변경 이유가 다르므로 CommandPort와 QueryPort를 분리한다. Nest 모듈에서 추상 계약과 구현을 연결한다. [백엔드 규칙](../../apps/backend/AGENTS.md)과 [sample 모듈](../../apps/backend/src/sample/sample.module.ts)을 따른다.

논리적 CQRS를 적용한다. TypeORM은 변경에 필요한 조회·잠금·저장을 하나의 트랜잭션으로 묶는다. 화면 조회는 SQL을 직접 관리하고 Reylo가 PostgreSQL에서 파라미터와 결과 타입을 추론한다. TypeScript 6, Webpack, Jest에서 같은 코드를 사용하도록 생성한 TypeScript 모듈을 버전 관리한다.

기본 구성은 PostgreSQL 한 대와 쓰기·읽기 연결 풀 두 개다. 조회 연결은 진행 중인 쓰기 트랜잭션에 참여하지 않는다. 인스턴스별 두 풀의 연결 수를 합산해 관리한다. 조회 전용 DB를 지정하면 커밋 이후에도 복제 지연이 생길 수 있다.

### 프론트 내부 구조 (Next, RN 공통)

FSD 대신 현업에서 흔한 기능별 구조(Bulletproof React 방식)를 쓴다.

```
src/
├── app/          # 라우트 (Next App Router / Expo Router)
├── features/     # 도메인별 {api, components, hooks, types}
├── components/   # 공용 UI
├── hooks/
├── lib/
├── stores/
└── utils/
```

- import 방향은 `공용 → features → app` 한쪽으로만 흐른다. feature끼리는 import하지 않는다.
- 한 페이지에서만 쓰는 코드는 라우트 옆 `_components/`에 둔다 (Next).
- 컴포넌트는 폴더 하나에 묶는다: `Button/{Button.tsx, Button.test.tsx, index.ts}`. hooks·utils는 파일 두 개(`useX.ts`, `useX.test.ts`)로 둔다.
- 강제 수단: `tools/eslint/frontend-boundaries.mjs` (`app-boundaries/no-restricted-paths`).
- cosmetic mobile은 WebView 셸이라 이 구조를 적용하지 않는다.

### 테스트

| 종류                            | 위치                              | 도구                        | Nx 타깃 | 캐시 |
| ------------------------------- | --------------------------------- | --------------------------- | ------- | ---- |
| 프론트·패키지 단위              | 파일 옆 `*.test.ts(x)`            | Vitest (mobile은 jest-expo) | `test`  | O    |
| 백엔드 단위                     | 파일 옆 `*.spec.ts`               | Jest                        | `test`  | O    |
| 백엔드 E2E (HTTP + 실제 의존성) | `apps/backend/test/*.e2e-spec.ts` | Jest + Supertest            | `e2e`   | X    |
| 웹 E2E                          | `apps/web/*-e2e`                  | Playwright                  | `e2e`   | X    |
| 모바일 E2E                      | 보류                              | —                           | —       | —    |

클라이언트 최소 기준:

- 반드시 테스트한다: 분기가 있는 로직·훅, 상태가 있는 컴포넌트, 앱별 핵심 흐름 E2E 3~5개, 버그 재현.
- 하지 않는다: 표시만 하는 컴포넌트, 스냅샷, 생성된 api-client 코드.
- API 목은 MSW, 커버리지 목표는 두지 않는다.

### 문서와 AI 지침

- 루트 `AGENTS.md`에 공통 규칙, 각 앱 폴더 `AGENTS.md`에 앱 규칙을 둔다.
- `CLAUDE.md`는 같은 폴더 `AGENTS.md`의 심볼릭 링크다. Gemini CLI는 `contextFileName`으로 `AGENTS.md`를 읽는다.
- 레포 전체에 걸친 결정은 `docs/adr/`, 앱 내부 설계는 앱 폴더에 둔다.

### 강제 수단

- 커밋 시 git hook(lefthook): 바뀐 파일만 ESLint 자동 수정 → Prettier → 문서 검사. 푸시 시 `nx affected -t lint typecheck test`.
  AI 도구마다 hook 방식이 달라 모든 도구에 공통으로 걸리는 git hook을 쓴다.
- 문서 최신화: `pnpm docs:check`(링크, 레포 구성 표, CLAUDE.md 링크, ADR 목록)를 hook·CI에서 실행하고, 주 1회 doc-gardening 에이전트가 코드와 어긋난 문서를 고치는 PR을 연다.
- 생성물 보호: Claude Code는 `.claude/settings.json`의 `permissions.deny`로 편집을 막는다. 다른 도구는 CI의 생성물 일치 검사로 잡는다.

## 결과

- 구조 위반은 `pnpm lint`에서 실패한다. AI가 규칙을 어겨도 CI에서 걸린다.
- Nx 설정과 플러그인 버전 업그레이드(`nx migrate`)를 관리해야 한다.
- 백엔드 API를 바꾸면 생성 명령을 실행해야 프론트 타입이 갱신된다.
