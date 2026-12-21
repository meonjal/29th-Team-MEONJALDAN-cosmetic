# Cosmetic 문서 안내

[뷰티 커뮤니티 PRD](prd.md)에서 사용자 문제, 사업 가설, 확정된 화면 흐름과 논의 중인 랭킹 정책을 확인한다.

기능을 설계할 때는 [용어 사전](glossary.md)과 아래 요구사항을 먼저 읽는다. 여러 화면에 공통으로 적용되는 인증과 오류 처리는 [API 공통 규약](api-conventions.md)에서 확인한다.

작업을 시작할 때는 [이슈·브랜치·PR 절차](contributing.md)를 확인한다.

## 기능별 요구사항

| 영역   | 문서                                                                           | 결정할 수 있는 질문                                       |
| ------ | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| 회원   | [가입과 로그인](requirements/user/authentication.md)                           | 신규 가입과 기존 로그인의 차이는 무엇인가?                |
| 회원   | [프로필](requirements/user/profile.md)                                         | 사진 순서와 선호 브랜드를 어떻게 변경하는가?              |
| 회원   | [팔로우와 언팔로우](requirements/user/follow.md)                               | 중복 요청이나 맞팔로우 해제 시 어떤 관계가 남는가?        |
| 회원   | [인앱 알림과 수신 설정](requirements/user/notification.md)                     | 가입 시 어떤 설정을 만들고 누구에게 알리는가?             |
| 관리자 | [로그인과 잠금](requirements/admin/authentication.md)                          | 언제 잠기고 누가 해제하는가?                              |
| 관리자 | [계정 관리](requirements/admin/admin-management.md)                            | 초기화와 재활성화의 효과는 어떻게 다른가?                 |
| 관리자 | [회원 목록·검색·상세](requirements/admin/user-query.md)                        | 회원 문의 시 어떤 정보와 활동 수치를 확인할 수 있는가?    |
| 공통   | [브랜드](requirements/brand.md)                                                | 어떤 브랜드를 삭제할 수 있는가?                           |
| 공통   | [관심사](requirements/interest.md)                                             | 이름을 바꾸면 기존 선택은 어떻게 되는가?                  |
| 상품   | [분류와 상품 등록](requirements/product.md)                                    | 옵션이 없는 상품은 어떻게 등록하는가?                     |
| 상품   | [관리자 상품 카테고리 관리](requirements/admin/product-category-management.md) | 상위 분류를 숨기거나 삭제할 때 하위 상품은 어떻게 되는가? |
| 상품   | [관리자 상품 목록·검색·상세](requirements/admin/product-query.md)              | 등록한 상품이 회원 검색에서 보이지 않는 이유는 무엇인가?  |
| 상품   | [관리자 상품 수정·옵션·상태 관리](requirements/admin/product-management.md)    | 단종과 옵션 변경은 기존 글에 어떤 영향을 주는가?          |
| 상품   | [회원의 상품 검색과 태그 선택](requirements/product-catalog.md)                | 어떤 상품과 옵션을 게시글에 태그할 수 있는가?             |
| 댓글   | [게시글 댓글](requirements/post-comment.md)                                    | 댓글은 어떤 순서로 보이며 누가 수정·삭제할 수 있는가?     |
| 게시글 | [게시글 작성](requirements/post.md)                                            | 직접 입력한 상품과 등록 상품은 어떻게 구분하는가?         |
| 게시글 | [게시글 목록 조회](requirements/post-list.md)                                  | 홈·주제·회원·북마크·브랜드에서 어떤 글을 조회하는가?      |
| 게시글 | [팔로잉 게시글 목록 조회](requirements/following-posts.md)                     | 팔로우·해제·재팔로우 시 어떤 글을 보여 주는가?            |
| 게시글 | [게시글 상세 조회](requirements/post-detail.md)                                | 원글을 열면 어떤 정보와 내 반응 상태를 볼 수 있는가?      |
| 게시글 | [내 게시글 삭제](requirements/post-deletion.md)                                | 삭제 후 북마크·댓글·알림에는 무엇이 남는가?               |

## 변경 기준

- 요구사항에는 사용자의 목적, 정상 흐름, 예외와 기대 결과를 기록한다. 사용자에게 보이는 정책이 바뀔 때 해당 문서를 갱신한다.
- 호출 경로와 데이터 형식은 [OpenAPI](../apps/backend/openapi.json)와 [Swagger UI](http://localhost:3000/docs)에서 확인한다. 프론트엔드는 [생성 클라이언트](../apps/shared/api-client/src/index.ts)를 사용한다. 호출 방식만 바뀌면 요구사항은 그대로 유지한다.
- 설계 결정과 근거는 [ADR](adr/)에 기록한다. 공통 문서는 루트 `docs/`에 둔다. 앱 전용 문서는 각 앱의 `docs/`에서 관리하고 이 문서와 해당 앱의 AGENTS.md에서 연결한다.

## 백엔드 개발

[작업 지침](../apps/backend/AGENTS.md) · [아키텍처](../apps/backend/docs/architecture.md) · [코드 작성 기준](../apps/backend/docs/coding-conventions.md)

## 환경 설정과 운영

- [백엔드 실행과 DB 마이그레이션](../apps/backend/docs/setup.md)
- [사용자 웹 로그인과 세션](../apps/web/user/AGENTS.md#카카오-로그인과-세션) · [모바일 WebView 실행](../apps/mobile/AGENTS.md#실행테스트)
- [백엔드 인증 설정과 관리자 복구](../apps/backend/docs/authentication.md)
- [R2·S3 설정과 미디어 처리](../apps/backend/docs/storage.md)
- [Docker, Cloudflare, GitHub Actions와 Vercel 배포](deployment.md)

## ADR 목록

- [0001. 레포 구조](adr/0001-repo-structure.md)
- [0002. Vercel 웹과 맥 백엔드 배포](adr/0002-onprem-deployment.md)
- [0003. 사용자 웹과 WebView의 서비스 세션](adr/0003-user-sessions.md)
- [0004. 애플리케이션의 참조 무결성 관리](adr/0004-referential-integrity.md)
- [0005. 사용자와 관리자 API의 외부 주소 및 Worker 분리](adr/0005-api-workers.md)
- [0006. GitHub 이슈로 기능의 완료 조건 추적](adr/0006-issue-workflow.md)
