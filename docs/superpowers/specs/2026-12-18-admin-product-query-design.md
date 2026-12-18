# 관리자 상품 조회 설계

[이슈 #72](https://github.com/meonjal/29th-Team-MEONJALDAN-cosmetic/issues/72) · [요구사항](../../requirements/admin/product-query.md) · [회원 카탈로그 설계](2026-12-18-product-catalog-design.md) · [응답 규약](../../api-conventions.md)

## 책임과 접근 경계

기존 product의 ProductModule에 관리자 조회 유스케이스와 AdminProductQueryPort를 둔다. 목록 요약과 상세는 조회 전용 모델이다. Product의 등록 규칙이나 상태를 바꾸지 않는다. 회원 ProductCatalogModule의 공개 조건을 완화하거나 요청자가 공개 범위를 전환하는 플래그를 추가하지 않는다.

| 관리자 GET                  | operationId       | 결과                              |
| --------------------------- | ----------------- | --------------------------------- |
| `/api/products`             | listAdminProducts | data 배열과 pagination.nextCursor |
| `/api/products/{productId}` | getAdminProduct   | data 단건                         |

기존 AdminEndpoint와 관리자 세션 검증을 적용한다. 관리자 API와 통합 명세에만 두 경로를 등록한다. [Worker](../../../infra/cloudflare/api-routes.mjs)의 기존 관리자 경로를 사용한다. 응답은 `Cache-Control: private, no-store`로 설정한다. 회원 API에서는 해당 경로가 404이고 기존 `/api/catalog/products` 계약은 그대로다.

## 목록 입력

| 선택 필드          | 규칙                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| query              | 앞뒤 공백 제거 후 0~200 코드 포인트. 빈 문자열은 조건 해제. NUL 거절. 상품명에 대소문자 무시 부분 일치. 바인딩한 검색어에서 %, _, 역슬래시는 일반 문자로 처리 |
| productId, brandId | 각각 상품과 브랜드 ID 정확히 일치                                                                                                                             |
| categoryId         | 선택 분류 자신과 모든 하위 분류 포함. 활성 여부 무관                                                                                                          |
| status             | DRAFT, ACTIVE, INACTIVE, DISCONTINUED 중 하나. 생략하면 전체                                                                                                  |
| limit, cursor      | 기본 20, 정수 1~50. 첫 요청은 cursor 생략                                                                                                                     |

모든 조건은 AND다. 경로와 쿼리의 ID는 UUID v4다. 유효한 ID로 목록에서 일치하는 상품이 없으면 200과 빈 배열, nextCursor는 null이다. 미지원 키, 중복 키, 잘못된 형식은 400이다.

등록 시각과 상품 ID를 차례로 내림차순 정렬한다. DB 시각의 마이크로초를 보존해 마지막 반환 행의 (created_at, id)보다 작은 행을 limit + 1개 읽는다. 추가 행이 있을 때만 커서를 발급한다. 전체 건수와 임의 페이지 이동은 제공하지 않는다.

커서에 버전, 관리자 상품 목록 구분값, 정규화한 조건의 SHA-256 요약값, 경계 시각과 ID를 담는다. 조건은 고정 순서로 직렬화하고 UUID는 소문자, 검색어는 trim 후 원래 대소문자, 미지정은 null로 통일한다. limit 변경은 허용한다. 다른 조건·종류의 커서와 잘못된 경계값은 400이다. 요청마다 권한을 확인한다. 페이지 사이에 스냅샷을 고정하지 않는다. 기준 행이 사라져도 다음 페이지로 이동하며 새 상품은 새로고침으로 확인한다.

## 조회 모델

- 공통 필드로 id, name, status, brandId, brandName, categoryId, productType, categoryPath, coverImageUrl, variantCount, activeVariantCount, createdAt, updatedAt을 제공한다. 시각은 상품 행 기준이다. 종류는 분류에서 가져오며 경로는 루트부터 연결 분류까지 각 단계의 id, name, isActive를 담는다.
- 상세에는 description, images, variants, isSelectable, selectionBlockReasons를 추가한다. 사진은 id, sortOrder, url을 제공하고 첫 사진을 대표로 사용한다. 옵션은 id, name, isDefault, isActive, price, sortOrder를 제공한다. 두 배열 모두 (sortOrder, id) 오름차순이다. 비활성 옵션까지 최대 500개, 사진 최대 20개를 한 번에 확인한다. price는 원 단위 정수 또는 null이다.
- isSelectable은 [회원 카탈로그의 분류 판정](../../../apps/backend/src/app/catalog-categories.ts)과 상품·옵션 조건에 맞춰 요청 시 계산한다. 사유 배열이 비면 true다. 아래 순서로 해당 사유를 한 번씩 담는다. 별도 상태 컬럼은 만들지 않는다.

| 사유                  | 판정                                         |
| --------------------- | -------------------------------------------- |
| PRODUCT_NOT_ACTIVE    | 상품 상태가 ACTIVE 이외                      |
| BRAND_MISSING         | 브랜드 참조 유실                             |
| CATEGORY_PATH_INVALID | 분류 누락, 순환, 종류 불일치 또는 3단계 초과 |
| CATEGORY_INACTIVE     | 유효한 경로에 비활성 단계 존재               |
| CATEGORY_NOT_LEAF     | 연결된 분류에 비활성 포함 하위 분류 존재     |
| NO_ACTIVE_VARIANT     | 활성 옵션이 0개                              |

브랜드나 분류 참조가 깨져도 원본 ID를 보존한다. 브랜드 누락 시 brandName은 null, 잘못된 분류 경로는 빈 배열과 productType null로 응답하고 정합성 오류를 기록한다. 분류 필터는 선택 ID가 존재할 때만 자신과 실제 연결된 하위 ID를 최대 3단계까지 중복 없이 탐색한다. 사진 누락은 신규 태그 선택을 차단하지 않는다.

## 일관성 및 비용

1. 목록은 상품 ID를 먼저 제한한 뒤 반환 대상에 대해서만 분류·브랜드, 대표 사진, 옵션 수를 집계한다. 상세는 사진과 옵션을 각각 집계한다. 상품별 반복 쿼리와 사진 수 × 옵션 수만큼의 행 증가를 피한다. 각 요청은 단일 SQL 문으로 일관된 시점의 데이터를 읽는다. 쓰기 잠금은 사용하지 않는다.
2. DB 조회 후 반환할 유효한 상품 이미지 키만 기존 저장소 포트로 300초간 서명한다. 키는 노출하지 않는다. 누락·비정상 키의 URL은 null로 두고 오류를 기록한다. 사진이 없으면 빈 배열을 반환한다.
3. 인증 실패 401, 비밀번호 변경 필요 403, 상세 상품 부재 404, DB 또는 서명 서비스 장애 503을 구분한다. 장애를 빈 결과로 바꾸지 않는다.
4. 현재 최신순 인덱스는 ACTIVE 전용이다. 구현 시 상품 10만 건 이상에서 전체·브랜드·상태·상위 분류·부분 문자열 검색별 첫 페이지와 깊은 커서의 실행 계획, 읽은 블록 수, p95를 기록한다. 순차 스캔과 정렬 비용을 확인해 전체 상태용 (created_at, id) 인덱스와 검색 인덱스 필요성을 결정한다.

## 구현 PR 검증 기준

- [요구사항의 시나리오](../../requirements/admin/product-query.md)에 더해 회원 세션만 보낸 경우, 비밀번호 변경 대상 관리자, 사용자·관리자 Swagger 분리와 기존 등록 API 회귀를 검증한다.
- 검색어 0·200·201자와 특수 문자, limit 0·1·50·51, 잘못된 UUID, 조건이 다른 커서, 같은 등록 시각의 상품, 마지막 빈 페이지를 확인한다.
- 사진 1·20장, 옵션 1·500개, 가격 null과 0, 기본 옵션과 이름 있는 단일 옵션, 참조 유실 및 서명 장애를 검증한다. 상품 상태와 분류·옵션 활성 조합별로 isSelectable과 실제 회원 조회 결과를 대조한다.
- 페이지 사이 등록·상태 전환과 상세 조회 도중 옵션 변경을 재현한다. 한 응답에서 옵션 수와 배열이 일치하고 변경되지 않은 상품이 중복·누락되지 않아야 한다. 전체 E2E와 성능 측정 결과는 구현 PR에 남긴다.
