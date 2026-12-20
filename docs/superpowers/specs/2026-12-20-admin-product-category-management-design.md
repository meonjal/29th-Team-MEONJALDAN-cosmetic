# 관리자 상품 카테고리 관리 설계

[이슈 #83](https://github.com/meonjal/29th-Team-MEONJALDAN-cosmetic/issues/83) · [요구사항](../../requirements/admin/product-category-management.md) · [상품 편집](2026-12-19-admin-product-management-design.md) · [회원 카탈로그](2026-12-18-product-catalog-design.md) · [API 규약](../../api-conventions.md)

## 분류 한 건과 트리의 책임

[ProductCategory](../../../apps/backend/src/product-category/domain/product-category.ts)는 자체 이름, 순서와 활성 설정을 변경한다. 등록과 편집에 같은 이름 정규화와 순서 검증을 적용한다. 이름 비교는 trim 후 기존 DB 유일 제약을 따른다. 대소문자 변환과 내부 공백 병합은 하지 않는다. productType과 parentId는 등록 시 결정하고 이후 고정한다.

| 값                  | 출처와 의미                                                              |
| ------------------- | ------------------------------------------------------------------------ |
| isActive            | 분류 한 건에 저장된 관리자 설정. 기존 의미를 유지한다.                   |
| isEffectivelyActive | 루트에서 해당 분류까지 연결이 유효하고 모든 단계가 활성일 때 참이다.     |
| isLeaf              | 비활성 포함 직속 자식이 없을 때 참이다.                                  |
| hasProducts         | 상태와 관계없이 해당 ID를 직접 참조하는 상품이 하나라도 있는지 나타낸다. |
| version             | 해당 행의 이름·순서·자체 활성 설정을 변경할 때만 교체하는 UUID v4다.     |

관리자 목록은 전체 분류와 상품 존재 여부를 한 SQL 문으로 읽고 부모부터 순회한다. 자체 설정과 상위 결과를 합쳐 유효 활성 여부를 계산한다. 탐색은 방문 ID와 최대 깊이로 제한한다. 고아·순환·종류 불일치·깊이 초과는 정합성 오류로 기록하고 정상 노출이나 신규 연결을 허용하지 않는다. 숨겨진 경로와 구조 오류를 구분한다.

- 회원 노출은 [기존 활성 경로 조회](../../../apps/backend/src/app/catalog-categories.ts)와 일치해야 한다. 상품 등록 후보는 isEffectivelyActive와 isLeaf가 모두 참인 분류다. 하위 분류를 추가하려면 경로가 활성이고 depth가 3 미만이며 hasProducts가 거짓이어야 한다.
- 삭제 가능 조건은 자체 비활성, isLeaf, 상품 없음이다. 조회 값은 안내용이며 저장 시 최신 참조를 검사한다.
- 부모 설정, 자식 추가·삭제, 상품 이동은 다른 분류의 version을 바꾸지 않는다. 하위 분류와 products, product_variants, post_product_tags는 일괄 갱신하지 않는다. 상품 편집 버전도 그대로 둔다. 상품을 활성으로 저장할 때 경로를 다시 검증한다.

## 관리자 전용 HTTP 계약

기존 /api/product-categories 경로와 관리자 세션을 사용한다. 변경 요청에는 X-CSRF-Protection 헤더가 필요하다. 사용자 /api/catalog/product-categories의 응답 필드와 관리자·사용자 Worker 분리를 유지한다.

| 요청                                                          | operationId                | 성공 응답                                                                            |
| ------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------ |
| GET /api/product-categories                                   | listAdminProductCategories | 200. 기존 평면 배열에 version, isEffectivelyActive, hasProducts 추가                 |
| POST /api/product-categories                                  | createAdminProductCategory | 201. 기존 응답에 같은 세 필드 추가. 신규 분류는 자체 활성, 유효 활성, 연결 상품 없음 |
| PATCH /api/product-categories/{categoryId}                    | updateAdminProductCategory | 200. data에 저장한 id와 version 반환                                                 |
| DELETE /api/product-categories/{categoryId}?version={version} | deleteAdminProductCategory | 204. 본문 없음                                                                       |

PATCH 본문 예시

```json
{
  "version": "27a45e31-499a-4f81-bc49-07a89ff39928",
  "name": "립 메이크업",
  "sortOrder": 20,
  "isActive": false
}
```

version 외에 세 필드 중 하나 이상을 보낸다. 생략한 값은 유지하고 0과 false는 변경값으로 처리한다. null, 미지원 필드, NUL 문자, 공백뿐인 이름, 소수 순번, 문자열 불리언은 거절한다. 정규화 후 동일하면 updated_at과 버전을 유지한다. 오래된 버전은 같은 내용이라도 충돌이다. DELETE는 본문 없이 쿼리에 버전 하나를 받는다. 성공하면 부모의 말단 여부와 전체 하위 노출이 달라질 수 있으므로 관리자 목록을 다시 읽는다.

| HTTP      | 오류와 대응                                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400       | VALIDATION_FAILED 또는 PRODUCT_CATEGORY_INVALID. 경로·버전은 UUID v4, 이름과 순번은 [요구사항](../../requirements/admin/product-category-management.md)의 범위를 적용한다. |
| 401 / 403 | 관리자 인증 실패 / 초기 비밀번호 변경 필요 또는 CSRF 헤더 누락                                                                                                             |
| 404       | CATEGORY_NOT_FOUND. 삭제 재시도도 동일하다. 등록 시 부모 누락은 기존 CATEGORY_PARENT_NOT_FOUND를 유지한다.                                                                 |
| 409       | CATEGORY_VERSION_CONFLICT, CATEGORY_NAME_CONFLICT, CATEGORY_PATH_INVALID. 충돌 시 최신 목록을 확인한다.                                                                    |
| 409 삭제  | CATEGORY_STILL_ACTIVE → CATEGORY_HAS_CHILDREN → CATEGORY_HAS_PRODUCTS 순서로 첫 실패를 반환한다.                                                                           |
| 503       | DB 장애. 변경 확인 전 자동 재시도하지 않는다.                                                                                                                              |

## 저장과 동시성

product_categories에 version UUID NOT NULL을 추가한다. [상품 버전 마이그레이션](../../../apps/backend/db/migrations/0024_product_version.sql)처럼 기존 행별로 버전을 발급하고 이후 신규 행은 gen_random_uuid()를 사용한다. 컬럼 설명과 Drizzle 메타데이터를 포함한다. 기존 parent_id와 name의 NULLS NOT DISTINCT 유일 제약, products.category_id 인덱스를 활용한다. 노출 여부와 상품 수는 저장하지 않는다.

ProductCategoryTx가 쓰기 경계를 갖는다. 같은 트랜잭션의 CommandPort로 상태와 참조를 검증한다. FK가 없으므로 등록, 이동, 발행을 포함해 참조를 만드는 모든 경로에서 잠금 순서를 지켜야 한다.

1. 쓰기에 필요한 현재 경로와 목적지 경로의 ID를 수집한다. 활성 경로만 읽어 비활성 대상을 없는 것으로 오인하지 않는다. 잠금 순서는 브랜드 → 분류 → 상품 → 옵션 → 사진이다. 분류 안에서는 경로들을 합쳐 ID 오름차순으로 잠근다. 같은 ID는 처음부터 가장 강한 모드로 한 번만 잠근다.
2. 분류 수정·삭제는 대상에 FOR UPDATE를 잡는다. 상위 경로 검증이 필요한 경우 조상은 FOR SHARE로 같은 정렬 순서에 포함한다. 최신 행의 존재와 버전을 먼저 검사한다. 삭제는 잠금 획득 뒤 별도 SQL로 직속 자식과 상품 존재를 모든 상태에서 재확인한다. 참조 행 전체를 잠그거나 연쇄 삭제하지 않는다.
3. [하위 분류 등록](../../../apps/backend/src/product-category/infra-persistence/command/product-category-command.adapter.ts)은 직속 부모에 FOR UPDATE, 나머지 조상에 FOR SHARE를 적용한다. [상품 등록](../../../apps/backend/src/product/infra-persistence/command/product-command.adapter.ts)은 브랜드 이후 분류 경로 전체에 FOR SHARE를 적용한다. 두 경로 모두 잠금 대기 후 새 SQL로 경로 유효성, 활성 여부, 깊이와 직속 자식·상품 조건을 다시 읽는다. 현재 직속 행 위주 검사를 이 단계에서 보완한다.
4. 상품 이동은 기존·대상 경로를 함께 잠그고 목적지 활성과 말단 여부를 재검사한다. 비활성 경로에서 벗어나는 이동은 허용한다. [게시글 발행](../../../apps/backend/src/post/infra-persistence/command/post-command.adapter.ts)은 현행 잠금 후 재조회 규칙을 유지한다. 숨김이 먼저 끝나면 신규 태그를 거절하고 발행이 먼저 끝나면 기존 스냅샷을 보존한다.
5. 변경이 있을 때만 해당 분류의 버전과 updated_at을 갱신한다. 서로 다른 형제를 같은 이름으로 바꾸는 경합은 DB 유일 제약으로 차단하고 기존 CATEGORY_NAME_CONFLICT로 변환한다. 전체 트리 잠금과 형제 순번 재계산은 수행하지 않는다.

상위 숨김을 먼저 공개하면 구버전 상품 등록이 비활성 조상을 놓칠 수 있다. **1단계**에서 버전·관리자 조회와 등록 경로 검증을 먼저 배포한다. 기존 상품 편집과 게시글 발행의 잠금도 회귀 검증한다. **2단계**에서 PATCH·DELETE를 공개한다. 두 단계 모두 통합 OpenAPI와 생성 클라이언트를 갱신한다. 숨김이 사용된 뒤에는 1단계까지 롤백할 수 있도록 버전 컬럼과 경로 검사를 유지한다.

## 구현 PR의 검증 기준

- 관리자 세션과 권한, CSRF, 사용자 도메인의 변경 경로 404, 기존 회원 분류 응답의 호환성을 검증한다.
- 이름 0·1·100·101자와 앞뒤 공백·NUL, 최상위 및 형제 중복, 순번 -1·0·최대·초과·소수, 동점 ID 정렬, 3단계와 4단계 등록을 확인한다.
- 상위 숨김 → 자식 자체 설정 변경 → 상위 복구 전후의 트리, 상품 상세 제한 사유, 회원 목록·상세·옵션과 발행 결과를 대조한다. 기존 글의 태그와 위치 및 상품 자체 버전이 유지돼야 한다.
- 활성 빈 분류, 비활성 자식, 네 상품 상태 각각의 삭제 차단, 마지막 자식 삭제와 부모의 등록 가능 여부, 재삭제·이름 재사용·이전 버전 요청을 확인한다.
- PostgreSQL에서 같은 버전 수정·삭제, 형제 이름 경합, 상위 숨김과 하위 분류 추가·상품 등록·이동·발행의 양쪽 잠금 순서를 재현한다. 비활성 분류 삭제와 재활성화도 경합시킨다. 종료 후 참조 감사와 분류별 자식·상품 동시 존재 검사를 수행한다.
- 3단계 분류 1만 건과 상품 10만 건에서 전체 트리 조회, 상위 숨김·복구, 삭제 거절의 p95와 실행 계획, 잠금 대기, 변경 행 수를 측정한다. 조회 SQL 수가 분류 수에 비례하지 않고 상위 변경은 한 행만 수정해야 한다. 전체 백엔드 E2E와 배포 후 접근 경계 검증 결과를 이슈에 남긴다.
