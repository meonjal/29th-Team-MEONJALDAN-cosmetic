# user (Next.js)

루트 [AGENTS.md](../../AGENTS.md)를 먼저 따른다.

## 폴더 구조

```
src/
├── app/          # 라우트. page.tsx는 조립만 하고 로직을 넣지 않는다
│   └── **/_components/   # 그 라우트에서만 쓰는 컴포넌트
├── features/     # 도메인별 {api, components, hooks, types}. index.ts로만 공개
├── components/   # 이 앱 공용 UI (두 앱 이상이 쓰면 packages/design-system)
├── hooks/
├── lib/
├── stores/
├── utils/
└── test/         # 테스트 공통 설정 (setup.ts, render.tsx)
```

- import 방향: `공용 → features → app`. feature끼리는 import하지 않는다. 린트가 막는다.
- 컴포넌트는 폴더로 묶는다: `LikeButton/{LikeButton.tsx, LikeButton.test.tsx, index.ts}`.
- import 별칭은 `@/` (= `src/`).
- mobile WebView 안에서도 열린다. 네이티브 기능은 `@cosmetic/native-bridge` 메시지로 요청한다 (아직 미사용, 필요할 때 package.json에 추가).

## 데이터

- 서버 데이터는 `@cosmetic/api-client`가 생성한 React Query 훅을 그대로 쓴다. 예: `useGetHealth()`.
- 여러 쿼리를 조합하거나 가공할 때만 `features/*/api/`에 래퍼를 만든다.
- API 주소는 `NEXT_PUBLIC_API_URL`([.env.example](.env.example)).
- Vercel에서 브라우저는 같은 도메인의 `/api`를 호출한다. Next.js가 `COSMETIC_BACKEND_URL`로 전달한다.

## 테스트

- 실행: `pnpm nx test user`, E2E는 `pnpm nx e2e user-e2e`.
- 렌더링은 `src/test/render.tsx`의 `renderWithProviders`를 쓴다.
- API는 `src/test/setup.ts`의 MSW 서버가 생성된 목으로 응답한다. 테스트별 응답은 `server.use(getXxxMockHandler(...))`로 바꾼다.
- 반드시 테스트: 분기가 있는 hooks·utils, 상태·상호작용이 있는 컴포넌트, 버그 재현.
- 하지 않음: 표시만 하는 컴포넌트, 스냅샷.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
