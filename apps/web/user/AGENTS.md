# user (Next.js)

루트 [AGENTS.md](../../../AGENTS.md)를 먼저 따른다.

## 폴더 구조

```
src/
├── app/          # 라우트. page.tsx는 조립만 하고 로직을 넣지 않는다
│   └── **/_components/   # 그 라우트에서만 쓰는 컴포넌트
├── features/     # 도메인별 {api, components, hooks, types}. index.ts로만 공개
├── components/   # 이 앱 공용 UI
├── hooks/
├── lib/
├── stores/
├── utils/
├── DS/           # 디자인 시스템. 토큰과 공통 컴포넌트, 새 화면은 여기서 가져다 쓴다 (/ds에서 확인)
├── data/         # API 연결 전까지 쓰는 예시 리뷰와 제품
└── test/         # 테스트 공통 설정 (setup.ts, render.tsx)
```

- 넓은 컴퓨터 화면으로 열면 `/demo`의 휴대폰 목업 안에서 앱이 열린다 ([이동 규칙](src/lib/demo.ts)). 휴대폰과 WebView에서는 앱이 바로 열린다. `/ds`와 카카오 로그인 후 돌아오는 `/?login=`은 제외한다.
- 화면은 아직 API에 연결하지 않았다. 저장, 작성한 리뷰, 프로필은 기기의 localStorage에 남는다.
- `public/photos`는 임시 사진이라 정식 공개 전에 바꾼다. 그 전까지 `vercel.json`의 noindex 헤더를 유지한다.

- import 방향: `공용 → features → app`. feature끼리는 import하지 않는다. 린트가 막는다.
- 컴포넌트는 폴더로 묶는다: `LikeButton/{LikeButton.tsx, LikeButton.test.tsx, index.ts}`.
- import 별칭은 `@/` (= `src/`).
- mobile WebView 안에서도 열린다. 네이티브 기능은 `@cosmetic/native-bridge` 메시지로 요청한다 (아직 미사용, 필요할 때 package.json에 추가).

## 카카오 로그인과 세션

[백엔드 리다이렉트 설정](../../backend/docs/authentication.md#카카오-리다이렉트-설정)을 먼저 확인한다. [사용자 웹 환경 변수](.env.example)의 `API_ORIGIN`은 백엔드 주소다. 카카오 클라이언트 시크릿은 백엔드에서만 관리한다.

사용자 웹과 WebView는 같은 로그인 폼을 사용한다. [Next.js 프록시](next.config.js)가 `POST /auth/kakao`와 `GET /callback`을 백엔드에 전달한다. 두 경로는 브라우저 리다이렉트 전용이라 JSON API 명세에 포함되지 않는다. 신규 계정이면 가입 동의를 받은 뒤 새 로그인 요청으로 가입을 완료한다. 프로필 조회와 로그아웃은 같은 출처의 `/api`를 사용한다.

## 데이터

- 서버 데이터는 `@cosmetic/api-client`가 생성한 React Query 훅을 그대로 쓴다. 예: `useListInterests()`.
- 여러 쿼리를 조합하거나 가공할 때만 `features/*/api/`에 래퍼를 만든다.
- 사용자 웹은 같은 Origin의 `/api` 경로를 호출하고, Next.js 서버가 `API_ORIGIN`으로 전달한다. 카카오 로그인 폼과 콜백은 같은 Origin의 `/auth/kakao`와 `/callback`을 사용한다. Next.js는 두 요청을 백엔드로 전달한다. 카카오 설정은 백엔드에서만 읽는다.
- 운영 배포는 `COSMETIC_USER_API_URL`에 등록한 사용자 Worker를 API와 카카오 인증 양쪽에 사용한다.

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
