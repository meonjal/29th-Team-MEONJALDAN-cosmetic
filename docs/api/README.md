# Cosmetic API 개발 가이드

화면에서 수행할 작업을 고른 뒤 해당 문서의 호출 순서와 실패 처리부터 확인한다. 각 표의 첫 열은 [통합 OpenAPI](../../apps/backend/openapi.json)의 `operationId`이자 [생성 클라이언트](../../apps/shared/api-client/src/generated/api.ts)의 함수 이름이다. 파라미터, 필수 필드, 상태별 예시는 이 ID로 찾는다.

| 만들 화면             | 읽을 문서                              | 먼저 확보할 값                                        |
| --------------------- | -------------------------------------- | ----------------------------------------------------- |
| 회원 가입과 로그인    | [회원 인증](user/authentication.md)    | 브라우저 리다이렉트 또는 제공자 인증 결과             |
| 프로필 편집           | [프로필](user/profile.md)              | 회원 세션, 기존 사진과 선택 목록                      |
| 게시글 작성           | [게시글 작성](user/create-post.md)     | 회원 세션, 파일, 선택한 상품 옵션 ID 또는 직접 입력값 |
| 관리자 로그인         | [관리자 인증](admin/authentication.md) | 관리자 계정과 최초 비밀번호                           |
| 계정 생성과 잠금 해제 | [계정 관리](admin/admin-management.md) | 작업할 계정의 UUID                                    |
| 브랜드 등록과 검색    | [브랜드](admin/brand.md)               | 브랜드명 또는 검색어                                  |
| 관심사 등록과 선택    | [관심사](admin/interest.md)            | 표시 이름과 정렬 순서                                 |
| 분류·상품 등록        | [상품](admin/product.md)               | 브랜드 ID, 활성 최하위 분류 ID, 상품 사진             |

## 연동 순서

1. [용어 사전](glossary.md)에서 어떤 ID를 저장하고 전달하는지 확인한다. 처음 연동할 때는 [공통 규칙](conventions.md)도 읽는다.
2. `pnpm nx serve backend`로 통합 서버를 실행한다. [Swagger UI](http://localhost:3000/docs)에서 요청 예시를 선택하고 [실행 중인 명세](http://localhost:3000/docs-json)로 실제 노출 경로를 확인한다. 운영 모듈별 명세에는 해당 모듈의 경로만 있다.
3. 프론트엔드는 `@cosmetic/api-client`에서 표의 함수를 가져온다. 타입이 별도로 export되지 않으면 `Parameters<typeof createPost>[0]`처럼 함수에서 요청 타입을 얻는다. 생성 파일은 직접 수정하지 않는다.
4. 예시 ID를 앞 단계 응답으로 교체한다. 인증 만료, 빈 목록, 중복 요청과 부분 실패도 테스트한다. 아직 없는 조회 경로나 상품 검색 기능은 구현된 것처럼 호출하지 않는다.

## 계약을 바꿀 때

백엔드 Controller와 DTO 및 예시를 수정하고 `pnpm api:generate`를 실행한다. 관련 시나리오 표를 갱신하고 `pnpm api:check`와 `pnpm docs:check`를 실행한다. 변경된 명세와 생성물을 함께 커밋한다. 수동 Backend CI의 contract 작업이 같은 검사를 수행한다.

API 표는 함수명, HTTP 메서드와 경로, 성공 상태를 한 행에 둔다. 각 공개 JSON 작업은 한 문서의 표에서 관리하고 다른 문서에서는 링크로 참조한다. 스키마 검사는 값의 형식과 구조를 확인한다. 실제 계정 권한, 저장소 업로드, 동시성은 백엔드 E2E에서 검증한다.
