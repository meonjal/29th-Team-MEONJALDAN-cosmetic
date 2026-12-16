# 상품 등록

[관리자 로그인](authentication.md) 후 [브랜드](brand.md)를 결정한다. 상품과 옵션의 차이는 [용어 사전](../glossary.md)을 참고한다.

| 함수                           | 요청                                         | 성공 | 화면 처리                               |
| ------------------------------ | -------------------------------------------- | ---- | --------------------------------------- |
| `listAdminProductCategories`   | `GET /api/admin/product-categories`          | 200  | 깊이 우선으로 정렬된 목록에서 트리 구성 |
| `createAdminProductCategory`   | `POST /api/admin/product-categories`         | 201  | 새 분류 등록 후 목록 새로고침           |
| `issueAdminProductImageUpload` | `POST /api/admin/products/image-upload-urls` | 201  | 사진마다 서명 URL과 objectKey 확보      |
| `createAdminProduct`           | `POST /api/admin/products`                   | 201  | 생성된 상품과 옵션 ID 확인              |

1. 최상위 분류에는 `productType`을 COSMETIC 또는 DEVICE로 지정한다. 하위 분류는 상위 유형을 상속한다. 최대 3단계까지 만들 수 있다. 상품이 연결된 분류나 비활성 분류에는 하위 분류를 추가하지 않는다.
2. 상품에는 활성 최하위 분류의 `categoryId`와 `brandId`, 이름을 지정한다. `variants`는 1~500개다. 옵션이 없으면 `"variants": [{}]`로 기본 옵션을 만든다. 가격은 옵션별 원 단위 정수이며 미정과 0원을 구분한다.
3. JPEG, PNG, WebP 사진 1~20장(각 최대 10 MiB)을 [서명 URL로 PUT](../conventions.md)한다. 성공한 파일의 `objectKey`를 images 배열에 담는다. 첫 사진이 대표이므로 업로드 완료 순서와 무관하게 사용자가 정한 순서를 유지한다. 별도 완료 호출은 없다.
4. 제출 성공 후 `data.variants[i].id`가 [게시글의 등록 상품 태그](../user/create-post.md)에 사용할 옵션 ID다. 상품 ID와 혼동하지 않는다.
