# 브랜드 등록과 검색

[관리자 로그인](authentication.md) 후 등록한다. [프로필](../user/profile.md)과 [상품 등록](product.md)에 브랜드 ID를 사용한다.

| 함수               | 요청                            | 성공 | 화면 처리                            |
| ------------------ | ------------------------------- | ---- | ------------------------------------ |
| `createAdminBrand` | `POST /api/admin/brands`        | 201  | 등록한 ID 보관                       |
| `updateAdminBrand` | `PATCH /api/admin/brands/{id}`  | 200  | 이름이나 정렬 순서 중 하나 이상 전달 |
| `deleteAdminBrand` | `DELETE /api/admin/brands/{id}` | 204  | 참조가 없을 때 삭제                  |
| `searchBrands`     | `GET /api/brands`               | 200  | 회원 API에서 로그인 없이 조회        |

이름은 앞뒤 공백을 제거한 1~40자다. 정렬 순서 기본값은 1000이다. 선호 브랜드나 상품이 참조 중이면 삭제할 수 없다.

대소문자를 구분하지 않는 부분 검색을 지원한다. 다음 페이지는 검색어를 유지하고 `pagination.nextCursor`를 가공 없이 넘긴다. null이면 끝이다. 검색어를 바꾸거나 커서가 유효하지 않으면 첫 페이지부터 다시 조회한다.
