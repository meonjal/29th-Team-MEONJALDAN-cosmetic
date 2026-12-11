# api-client

루트 [AGENTS.md](../../AGENTS.md)를 먼저 따른다.

`apps/backend/openapi.json`에서 orval로 생성한 타입, React Query 훅, MSW 목을 담는다.

- `src/generated/`는 직접 고치지 않는다. `pnpm api:generate`로 다시 만든다.
- 손으로 쓰는 코드는 `src/lib/`뿐이다. `http.ts`는 모든 요청이 거치는 fetch 래퍼다. 인증 헤더·공통 에러 처리는 여기에 둔다.
- 진입점: `@cosmetic/api-client` (앱 코드), `@cosmetic/api-client/mocks` (테스트 전용 MSW 핸들러).
- 생성 설정: [orval.config.ts](orval.config.ts)
