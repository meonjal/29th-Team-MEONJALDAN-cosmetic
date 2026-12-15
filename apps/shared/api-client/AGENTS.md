# api-client

루트 [AGENTS.md](../../../AGENTS.md)를 먼저 따른다.

`apps/backend/openapi.json`에서 orval로 생성한 타입, React Query 훅, MSW 목을 담는다.

- `src/generated/`는 직접 고치지 않는다. `pnpm api:generate`로 다시 만든다.
- 생성 캐시는 선행 작업 `backend:openapi`가 출력한 명세를 기준으로 한다.
- 손으로 쓰는 코드는 `src/lib/`뿐이다. `http.ts`는 모든 요청이 거치는 fetch 래퍼다. 인증 헤더·공통 에러 처리는 여기에 둔다.
- 진입점: `@cosmetic/api-client` (앱 코드), `@cosmetic/api-client/mocks` (테스트 전용 MSW 핸들러).
- 생성 설정: [orval.config.ts](orval.config.ts)

생성 함수의 성공 결과는 `result.data`, 페이지 정보는 `result.pagination`에서 읽는다. React Query 훅의 HTTP 오류는 `ApiError`이며 상태는 `error.status`, 서버 오류 상세는 `error.body.error`에서 읽는다. 업무 분기는 `error.body.error.code`, 폼 검증은 `error.body.error.fields`, 요청 추적은 `error.requestId`를 사용한다. 공개 응답 타입은 `ApiResponse<T>`, `OffsetPageResponse<T>`, `CursorPageResponse<T>`다. 204는 `undefined`로 반환한다.
