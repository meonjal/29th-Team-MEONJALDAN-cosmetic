# 게시글 상세 조회와 상품 태그 위치 도메인 설계

2026-12-18 · 구현 전 검토안 · [사용자 요구사항](../../requirements/post-detail.md) · [공통 규약](../../api-conventions.md) · [아키텍처](../../../apps/backend/docs/architecture.md) · [저장 구조](../../../apps/backend/src/app/schema.ts)

## 결정과 대안

게시글 한 건을 읽는 책임은 기존 `post` 모듈에 둔다. 작성용 `Post`는 발행 시 새 ID를 생성하므로 조회 결과를 복원하는 데 사용하지 않는다. `PostDetail`은 조회자에 따라 달라지는 읽기 모델이다. 상세 조회 API를 추가하고 [게시글 작성](../../requirements/post.md) 계약을 확장한다. 기존 발행 트랜잭션과 상품 태그 테이블을 사용한다.

| 방식                                            | 장점                                      | 비용 및 판단                                                   |
| ----------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| 본문과 상태를 각각 호출                         | 개별 요청 재사용                          | 화면을 열 때 왕복이 늘고 수치와 내 상태가 다른 시점일 수 있다. |
| 상세와 댓글 첫 페이지까지 한 번에 조회          | 첫 댓글이 즉시 보인다.                    | 댓글 정렬·페이지 정책과 작성자별 사진 서명이 상세에 결합된다.  |
| 상세와 반응 요약을 함께 조회하고 댓글 목록 분리 | 상세 한 번으로 글과 버튼 상태가 일치한다. | 댓글을 펼칠 때 추가 호출이 필요하다. 이 방식을 제안한다.       |

향후 목록은 작성자 요약, 반응 수, 내 상태의 의미를 공유한다. 목록에서 상세 API를 글마다 호출하지 않는다. 목록용 대표 미디어와 페이지 조회는 별도 계약으로 둔다.

## 상품 태그 위치

### 도메인과 저장 방식

한 게시글에서 `PostProductTag` 하나는 위치가 없거나 사진 한 장의 점 하나만 갖는다. 위치는 태그와 함께 생성·제거되므로 독립 ID를 부여하지 않는다. 별도 위치 테이블이나 JSONB 배열을 두지 않고 기존 태그 행에 세 컬럼을 추가한다. 이 구조는 단일 위치 제약을 자연스럽게 표현하며 위치를 읽기 위한 추가 조인과 배열 집계가 필요 없다. 실제 조회 비용은 실행 계획으로 검증한다.

| 개념                      | 책임                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `PostProductTag`          | 작성 당시 상품 정보와 선택적인 `placement`를 가진다. 중복 판정은 기존 상품 정보만 사용한다.                                       |
| `PostProductTagPlacement` | 게시글에 속한 사진의 `postMediaId`와 `TagPosition`을 묶는 값 객체다.                                                              |
| `TagPosition`             | 사진 왼쪽 위를 원점으로 오른쪽·아래 방향의 상대 좌표를 검증한다. 두 수 모두 0 이상 1 이하이며 0.000001 단위로 표현 가능해야 한다. |

### 작성 계약과 저장 순서

`POST /api/posts` 요청 예시다. 등록 옵션과 직접 입력 양쪽에서 단수 `placement`를 생략하거나 null로 보내면 위치가 없다. 객체를 보내면 UUID v4인 `mediaUploadId`와 JSON 숫자 `x`, `y`가 모두 필요하다. 발행 성공 응답은 기존 계약을 유지한다.

```json
{
  "mediaUploadIds": ["d27adf1e-922e-4ed9-9ab5-e724536d4b5a"],
  "topicIds": ["6f137ce1-b612-4c87-a102-88623d680353"],
  "productTags": [
    {
      "brandName": "예시뷰티",
      "productName": "체리 틴트",
      "variantName": "03",
      "placement": {
        "mediaUploadId": "d27adf1e-922e-4ed9-9ab5-e724536d4b5a",
        "x": 0.25,
        "y": 0.7
      }
    }
  ]
}
```

1. `PostDraft`에서 UUID를 정규화하고 위치의 업로드 ID가 요청의 첨부 목록에 있는지 확인한다. 같은 옵션 ID 또는 정규화한 직접 입력 명칭 조합은 위치가 달라도 기존 `POST_DUPLICATE_PRODUCT_TAG`로 거부한다. 중복 키에 위치를 넣지 않는다.
2. `PostTx`는 기존 잠금 순서와 업로드 소유권·상태·만료 검사를 유지한다. 잠근 행에서 위치 대상이 IMAGE인지 확인한다. 영상만 첨부한 글도 위치 없는 태그를 허용한다.
3. `Post.publish`에서 첨부 ID를 먼저 생성하고 `mediaUploadId → postMediaId`로 매핑한다. 배열 인덱스나 잠금 순서로 연결하지 않는다. 요청 위치를 값 객체로 변환한다.
4. `PostCommandAdapter`에서 위치를 세 컬럼으로 펼친다. 같은 트랜잭션 안에서 첨부 행을 태그보다 먼저 저장한다. 발행 실패 시 글·첨부·태그·업로드 상태 변경·새 글 알림을 모두 롤백한다.

위치 배열, 누락 필드, 숫자 문자열, 범위·정밀도 초과, 첨부 목록 외 ID와 영상 위치는 400으로 거부한다. 요청 형식은 `VALIDATION_FAILED`, 위치 정책 위반은 `POST_INVALID_TAG_PLACEMENT`를 제안한다. 목록 안의 타인 소유 또는 없는 업로드는 기존 404, 만료·미완료·이미 연결된 업로드는 기존 409를 유지한다.

### 영속성 및 참조 무결성

아래는 후속 구현용 마이그레이션 초안이다. 세 컬럼은 모두 nullable이며 기본값을 지정하지 않는다.

```sql
ALTER TABLE post_product_tags
  ADD COLUMN post_media_id uuid,
  ADD COLUMN x numeric(7,6),
  ADD COLUMN y numeric(7,6),
  ADD CONSTRAINT post_tags_placement_check CHECK (
    (post_media_id IS NULL AND x IS NULL AND y IS NULL)
    OR (post_media_id IS NOT NULL AND x IS NOT NULL AND y IS NOT NULL
        AND x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1)
  );
```

- 기존 행은 세 값이 모두 NULL이다. 별도 보정 없이 읽을 수 있다. DB의 숫자 반올림 전에 애플리케이션에서 정밀도를 검사한다. 좌표 0은 유효하다.
- 기존 태그 순서와 옵션 중복 제약은 유지한다. 한 사진에 서로 다른 상품이 같은 위치를 쓸 수 있으므로 사진 ID나 좌표에는 유일성 제약을 추가하지 않는다.
- 물리 FK는 추가하지 않는다. 위치가 있으면 `post_media.id = post_product_tags.post_media_id`, 양쪽 `post_id` 일치, 연결된 업로드가 작성자 소유의 ATTACHED 이미지임을 보장한다. 발행 시 생성한 첨부만 참조한다. 향후 사진 제거 시 같은 트랜잭션에서 관련 위치를 먼저 해제한다.
- [무결성 감사](../../../apps/backend/src/app/integrity.ts)와 이관 검증에 누락·다른 글 연결·영상 참조 검사를 추가한다. 조회 시 이미 읽은 첨부 ID와 유형으로 대조한다. 잘못된 연결은 필수 참조 손상 정책으로 처리하며 다른 게시글의 미디어를 찾아 서명하지 않는다.

## 상세 조회 API 계약

`GET /api/posts/{postId}` · operationId `getPostDetail` · 사용자 API와 로컬 통합 앱에만 등록한다. 관리자 Worker와 관리자 앱은 404를 유지한다. 기존 사용자 Worker의 전달 경로를 사용한다.

`DatabaseGuard`와 `SessionGuard`를 적용하고 조회자는 `req.userId`에서만 얻는다. `uuidParam('postId')`로 UUID v4를 검사한다. GET 요청에 본문, 조회자 ID, CSRF 헤더를 요구하지 않는다. 응답은 `Cache-Control: private, no-store`로 보호하고 공통 요청 ID와 오류 형식을 유지한다.

200 응답의 `data` 예시다. URL은 설명용이며 서명 값은 생략했다.

```json
{
  "data": {
    "id": "bb101ed0-0c36-4ae3-8516-e03291876849",
    "createdAt": "2026-12-18T03:30:00.000Z",
    "content": null,
    "author": {
      "id": "06bd5dfe-625b-482f-bda4-068d55653a9a",
      "nickname": "민지",
      "profileImageUrl": null
    },
    "topics": [{ "id": "6f137ce1-b612-4c87-a102-88623d680353", "name": "립" }],
    "media": [
      {
        "id": "71601acf-690f-4cc0-b5ca-845639309aee",
        "mediaType": "IMAGE",
        "url": "https://media.example.com/photo.jpg",
        "width": 1080,
        "height": 1440,
        "durationMs": null,
        "thumbnailUrl": null
      }
    ],
    "productTags": [
      {
        "id": "b3ccda11-76dc-4da5-b669-f9fa772dcd24",
        "productVariantId": null,
        "brandId": null,
        "brandName": "예시뷰티",
        "productName": "체리 틴트",
        "variantName": "03",
        "placement": {
          "postMediaId": "71601acf-690f-4cc0-b5ca-845639309aee",
          "x": 0.25,
          "y": 0.7
        }
      }
    ],
    "likeCount": 12,
    "commentCount": 3,
    "viewer": {
      "isAuthor": false,
      "hasLiked": true,
      "hasBookmarked": true,
      "isFollowingAuthor": false
    }
  }
}
```

### 필드와 불변 조건

- `productTags[].placement`는 항상 반환한다. 세 컬럼이 모두 NULL이면 null, 위치가 있으면 `{ postMediaId, x, y }`다. ID는 같은 응답의 `media[].id`와 일치한다. DB 숫자는 JSON 숫자로 변환하고 업로드 ID는 노출하지 않는다.
- 모든 필드를 포함한다. 작성 시각은 UTC ISO 8601, 본문과 별명은 문자열 또는 null이다. 작성자 정보는 현재 공개 값과 대표 사진 하나만 노출한다. 별명 미설정 시 소셜 계정 실명으로 대체하지 않는다.
- `topics`는 현재 관심사명과 ID를 담고 마스터의 표시 순서와 ID 오름차순으로 정렬한다. 작성 순서는 저장되지 않는다. `media`와 `productTags`는 각 연결 행의 `sort_order` 순서로 반환한다. 배열 위치가 표시 순서다.
- 첨부 ID는 `post_media.id`다. 업로드 ID는 숨긴다. 첫 첨부가 대표다. 크기는 픽셀 단위다. IMAGE는 재생 시간과 썸네일이 null, VIDEO는 1~10,000ms와 JPEG 썸네일 주소를 갖는다.
- 태그 ID는 `post_product_tags.id`다. 등록 옵션은 저장된 옵션 ID로 상품과 브랜드를 찾아 브랜드 ID를 제공한다. 비활성 상품도 과거 명칭을 유지한다. 기본 옵션명은 null이다. 직접 입력은 두 참조 ID가 null이다. 이름으로 마스터를 추측하지 않는다. 기존 등록 옵션 참조가 깨져도 저장된 이름과 옵션 ID는 유지하고 연결 불가한 브랜드 ID만 null로 두며 무결성 이상을 기록한다.
- 두 수치는 0 이상의 정수다. 본인 좋아요도 센다. 팔로우는 조회자에서 작성자로 향하는 관계만 확인한다. 본인 글이면 `isAuthor=true`, `isFollowingAuthor=false`다. 작성자 여부 표시는 변경 API 권한 검사를 대체하지 않는다.

## 책임과 조회 흐름

1. `PostController`가 입력을 검증하고 `GetPostDetailUseCase`에 게시글 ID와 조회자 ID를 전달한다. 공개 계약은 `post/application/index.ts`에서 내보낸다.
2. `PostDetailService`가 `PostDetailQueryPort.findById(postId, viewerId)`를 호출한다. `PostDetailQueryAdapter`는 기존 조회 연결로 한 SQL 문을 실행한다. 반환값은 외부 URL 발급 전 내부 데이터인 `PostDetailRow` 또는 null이다. 이 객체를 HTTP 응답에 그대로 펼치지 않는다.
3. 서비스는 조회 가능 여부와 첨부 소유권을 확인하고 DB 조회가 끝난 뒤 URL을 발급한다. `post-media`에 최종 파일 경로 검증과 GET 서명을 위한 공개 읽기 계약을 둔다. `user`에는 기존 사진 소유권 검사를 재사용하는 대표 사진 읽기 계약만 노출한다. 현재 `UserModule`에서 내보내지 않는 사진 서비스나 쓰기 포트를 직접 참조하지 않는다. 모듈 조립 시 순환 의존성을 검사한다.
4. 응답 DTO는 허용한 필드만 매핑한다. 내부 키 필드, 임시 업로드 URL, 세션 정보, 다른 회원의 저장 상태는 제외한다. 앱의 상세 조회 자체는 알림을 읽음 처리하지 않는다.

### PostgreSQL 조회 전략

- `posts.id`로 한 행을 찾고 작성자를 확인한다. 주제·첨부·태그는 각각 독립된 집계 서브쿼리로 묶는다. 좋아요와 댓글은 해당 글을 조건으로 각각 집계한다. 일대다 관계를 한꺼번에 조인해 수치와 배열 원소가 곱해지는 문제를 막는다.
- `post_likes(post_id, user_id)`, `post_bookmarks(user_id, post_id)`, `user_follows(follower_id, followee_id)`의 존재를 확인한다. 댓글은 `post_comments_post_idx`를 활용한다. 세션 확인을 제외한 상세 데이터는 한 SQL 스냅샷으로 읽고 변경 중인 행을 잠그지 않는다.
- 현재 삭제·탈퇴 상태 컬럼이 없는 점을 전제로 한다. 글이나 작성자가 없으면 조회 결과는 null이다. 필수 주제·첨부 누락, 소유자 불일치 등 손상된 글은 서명 전에 차단하고 요청 ID와 오류 유형만 운영 경보에 남긴다. 읽으면서 데이터를 고치지 않는다. [참조 무결성 원칙](../../adr/0004-referential-integrity.md)을 따른다.
- 삭제·탈퇴 도입 시 공개 가능한 글과 댓글 조건을 상세·목록·알림에 함께 적용한다. 북마크의 삭제 표시 여부는 별도 목록 정책이다. 삭제 커밋 이후 시작한 조회는 콘텐츠를 반환하지 않는다. 커밋 전에 읽은 응답과 이미 발급된 URL은 즉시 회수되지 않는다.
- 첫 구현은 기존 인덱스를 활용한다. 반응이 많은 글에서 `EXPLAIN (ANALYZE, BUFFERS)`로 실제 스캔 행 수와 집계 비용을 측정한 후 추가 인덱스나 카운터 필요성을 판단한다.

### 파일 접근

`post_media`와 `media_uploads`를 연결해 작성자 소유의 ATTACHED 최종 파일만 허용한다. 24시간 제한은 첨부 전 업로드에 적용한다. 임시 키나 다른 회원의 객체는 서명하지 않는다. 대표 사진은 기존 프로필의 URL 우선순위를 유지하고 저장소 사진인 경우에만 서명한다.

[저장소 규칙](../../../apps/backend/docs/storage.md)에 맞춰 `ObjectStoragePort.presignGet`의 유효 시간을 300초로 제안한다. 원본 최대 5개, 영상 썸네일 1개, 대표 사진 1개로 서명은 최대 7개다. 객체별 존재 확인 요청은 보내지 않는다. URL 발급 성공과 실제 다운로드 성공을 구분한다. 서명 URL과 쿼리 문자열은 로그에 남기지 않는다.

## 오류와 검증 기준

| 조건                             | 응답 및 테스트 기대값                                                  |
| -------------------------------- | ---------------------------------------------------------------------- |
| DB 미설정                        | 503 `DATABASE_UNAVAILABLE`                                             |
| 비로그인·만료·관리자 쿠키 단독   | 401 `USER_UNAUTHORIZED`이며 ID 유효성이나 존재를 먼저 공개하지 않는다. |
| 유효한 세션과 잘못된 UUID        | 400 `VALIDATION_FAILED`, 필드 `postId`                                 |
| 없는 글·열람 불가·필수 참조 이상 | 404 `POST_NOT_FOUND`, URL 발급 0회                                     |
| 서명 서비스 이용 불가            | 503 `STORAGE_UNAVAILABLE`, 일부 서명된 결과를 반환하지 않는다.         |
| 예상하지 못한 내부 오류          | 500 `INTERNAL_ERROR`, 내부 경로나 SQL을 노출하지 않는다.               |

### 구현 후 QA 계획

- 등록 옵션과 직접 입력 각각에서 위치 생략·null·정상 위치를 작성하고 상세 응답까지 비교한다. 기존 행은 null, 좌측 상단은 (0, 0)이다. 사진 순서를 바꿔도 대상 ID와 좌표를 보존한다.
- 두 축 각각 0, 0.000001, 0.999999, 1을 허용하고 -0.000001, 1.000001, 0.1234567을 거부한다. 한 축 누락, 빈 객체, 다중 위치, 영상, 미첨부·타인 사진, 같은 태그의 사진만 바꾼 중복 요청을 검증한다.
- 같은 사진의 같은 점에 서로 다른 20개 태그 등록은 성공하고 21개는 실패한다. DB에서 부분 NULL 조합을 거부하고 다른 글의 사진 연결은 무결성 감사로 탐지한다.
- 같은 READY 사진을 두 요청이 동시에 발행하면 하나만 성공하고 다른 하나는 409다. 실패한 글과 태그, 알림이 남지 않고 성공한 위치가 올바른 첨부를 가리키는지 확인한다.
- 한 글을 작성자·팔로워·제삼자가 번갈아 조회한다. 한 방향 팔로우, 맞팔, 본인 좋아요, 타인의 북마크가 섞여도 각자의 상태만 표시되는지 확인한다.
- [요구사항의 경계 사례](../../requirements/post-detail.md)와 영상 단독 글, 대표 영상, 기본 옵션, 직접 입력과 등록 상품 혼합, 상품명 변경, 주제 표시 순서 동률을 검증한다.
- 첨부 5개·태그 20개·좋아요 2개·댓글 3개를 함께 넣고 배열 길이와 집계가 정확한지 확인한다. 프로필이나 태그 수에 따라 SQL 횟수가 늘지 않는지 측정한다.
- 격리된 PostgreSQL에서 첨부 참조 누락, 다른 작성자의 키, READY 상태, 만료 시각이 지난 ATTACHED, 서명 장애, 주소 만료 후 재요청을 검증한다.
- 좋아요가 없는 글에서 한 회원의 좋아요 등록·취소와 조회를 병행한다. 허용 조합은 (0, false)와 (1, true)뿐이다. 댓글 등록·팔로우·북마크 변경과 조회도 병행하고 커밋 후 재조회로 최종 상태를 검증한다.
- 사용자·통합 앱의 계약 일치, 관리자 앱과 Worker의 404, 캐시 헤더, 알림 미읽음 수 불변을 검사한다. 구현 PR에서 Swagger 예시·생성 클라이언트 갱신과 전체 E2E를 수행한다.
