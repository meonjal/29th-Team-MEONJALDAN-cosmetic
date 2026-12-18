# 팔로잉 게시글 목록 도메인 설계

[요구사항](../../requirements/following-posts.md) · [목록 공통 정책](../../requirements/post-list.md) · [팔로우 관계](../../requirements/user/follow.md) · [삭제 정책](../../requirements/post-deletion.md)

## 조회 기준과 책임

팔로잉 게시글은 조회자와 작성자 사이의 현재 관계로 범위를 좁힌 게시글 목록이다. `user`가 팔로우 관계의 생성·해제를 관리하고 `post`가 공개 여부와 목록 응답을 결정한다. 발행 당시의 수신자만 저장하는 알림은 과거 글과 수신 거부 회원을 빠뜨리므로 조회에 사용하지 않는다.

| 개념           | 표현과 책임                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 조회자         | 회원 세션의 `viewerId`. 관계 확인과 좋아요·북마크 판정에 같은 ID를 쓴다.                                                                                                  |
| 팔로잉 범위    | [PostFeedScope](../../../apps/backend/src/post/application/inbound/list-posts.usecase.ts)에 `{ kind: 'FOLLOWING' }` 추가를 제안한다. 작성자를 지정하는 AUTHOR와 구분한다. |
| 관계의 방향    | `user_follows.follower_id = viewerId`이고 `followee_id = posts.user_id`인 관계가 있어야 한다. 반대 방향만으로는 포함하지 않는다.                                          |
| 글의 공개 여부 | `posts.deleted_at IS NULL`이며 작성자가 조회자와 다르고 기존 목록의 작성자·첨부·주제·태그 참조 검증을 통과해야 한다. 향후 탈퇴·제재 정책도 공통 공개 조건에 반영한다.     |
| 결과 단위      | 게시글 한 건당 `PostSummary` 하나. 별도 피드 엔티티, 회원별 복제 테이블, 발행 시점의 배포 작업은 추가하지 않는다.                                                         |

## 사용자 API 제안

`GET /api/users/me/following-posts` · `listMyFollowingPosts` · 회원 세션 필수 · `Cache-Control: private, no-store`

[PostListController](../../../apps/backend/src/post/presentation/post-list.controller.ts)에 사용자 전용 경로를 추가한다. 관리자 API에는 등록하지 않는다. 기존 `GET /api/users/{userId}/followings`는 사람 목록, `GET /api/users/me/bookmarks`는 저장 항목 목록을 계속 담당한다.

- 요청은 기존 `PostPageQuery`의 `limit`(정수 1~50, 기본 20)과 `cursor`(첫 요청 생략, 최대 2,048자)만 사용한다. 회원 ID와 팔로우 시작 시각을 입력받지 않는다.
- 200 응답은 홈과 같은 `PostListResponse`다. `data[]`에 글 ID·작성 시각·작성자·첫 첨부·첨부 수·좋아요 수·댓글 수·조회자 상태를 담는다. `viewer.isAuthor`는 항상 false이며 `hasLiked`와 `hasBookmarked`는 조회자 기준이다. 북마크 상태 래퍼, 전체 본문, 파일 키, 전체 팔로잉 ID는 포함하지 않는다.
- 빈 결과는 `{"data":[],"pagination":{"nextCursor":null}}`이다. 관계나 게시글이 없어도 200을 반환한다. 잘못된 크기·커서는 400, 비인증·만료는 401, DB·미디어 서명 장애는 503이다. 실패한 요청에 빈 성공 응답을 주지 않는다.

## 페이지와 동시성

1. [커서 처리](../../../apps/backend/src/post/presentation/post-list-cursor.ts)에서 FOLLOWING에 한해 세션에서 확인한 **조회 회원 ID**를 범위 식별자로 넣는다. `FOLLOWING | viewerId | 작성 시각(UTC, 마이크로초) | 게시글 UUID` 순으로 기존 방식대로 인코딩한다. 컨트롤러의 공통 목록 처리에서 조회 범위와 커서 범위를 분리한다. 다른 계정·목록의 커서를 그대로 사용하면 400 `POST_LIST_CURSOR_INVALID`다. 커서는 서명된 권한 증명이 아니므로 재인코딩하더라도 SQL은 항상 현재 세션의 관계를 확인한다.
2. `ListPostsUseCase.list`와 [목록 조회 어댑터](../../../apps/backend/src/post/infra-persistence/query/post-list-query.adapter.ts)를 재사용한다. 후보 선정 시 아래 조건을 적용한 뒤 기존 요약 집계를 실행한다. 첫 페이지에서는 튜플 비교를 생략한다.

```sql
SELECT p.id, p.created_at AS sort_at
FROM posts p
WHERE p.deleted_at IS NULL
  AND p.user_id <> :viewer_id
  AND EXISTS (
    SELECT 1 FROM user_follows f
    WHERE f.follower_id = :viewer_id AND f.followee_id = p.user_id
  )
  AND (p.created_at, p.id) < (:cursor_at, :cursor_post_id)
ORDER BY p.created_at DESC, p.id DESC
LIMIT :limit_plus_one
```

3. 같은 시각은 UUID 내림차순으로 정렬한다. 유효한 글이 요청 크기를 초과할 때만 마지막 반환 글에서 다음 커서를 만든다. 손상된 참조는 기록 후 건너뛰고 마지막 검사 위치에서 보충한다. 반환 대상에만 기존 5분짜리 미디어 URL을 발급한다.
4. 후보·관계·반응은 한 SQL의 스냅샷에서 읽는다. 쓰기 잠금을 잡지 않는다. 이미 시작된 조회는 이전 상태를 반환할 수 있다. 보충 조회나 다음 페이지는 각 SQL 실행 시점의 커밋된 관계를 반영한다. 기준 글을 삭제하거나 작성자를 언팔로우해도 기준 행 조회 없이 이어간다. 전체 탐색 동안 고정된 결과를 보장하지 않는다.
5. 글 작성 시각만 정렬에 쓰므로 재팔로우해도 과거 글의 위치가 바뀌지 않는다. 같은 커서를 재시도하면 그사이 바뀐 관계나 삭제 상태에 따라 항목이 달라질 수 있다. 조회로 관계·북마크·알림을 변경하지 않는다.

## 성능 및 검증 계획

관계 목록을 먼저 페이지 단위로 가져오거나 작성자마다 API를 호출하면 오래전에 팔로우한 회원의 최신 글을 빠뜨릴 수 있다. DB에서 전체 관계를 대상으로 후보를 구한다. 우선 [기존 스키마](../../../apps/backend/src/app/schema.ts)의 관계 복합 기본 키와 `posts_recent_idx`, `posts_author_idx`를 활용한다. 초기 설계에는 마이그레이션이 없다.

| 검증                                   | 통과 기준                                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 단방향·역방향·맞팔·재팔로우            | 현재 정방향 관계의 글만 한 번씩 표시한다. 51번째 이후 팔로잉 회원의 최신 글도 포함한다.                                                                       |
| 알림 꺼짐·프로필 미완성·영상 대표 첨부 | 알림 설정과 무관하게 표시한다. 작성자 ID, 영상 썸네일, 조회자별 반응이 정확하다.                                                                              |
| 빈 관계·빈 글·삭제 글만 존재           | 200과 빈 배열, 마지막 커서는 null이다. 삭제 표시와 파일 서명이 없다.                                                                                          |
| 경계와 커서                            | 크기 0·51·소수는 400, 1·50은 성공한다. 기본 크기에서 19·20·21건, 동일 시각과 마이크로초 차이, 페이지 크기 변경, 다른 계정·목록 커서와 손상된 커서를 확인한다. |
| 동시 변경                              | 두 세션으로 팔로우·해제·발행·삭제 전후를 검증한다. 커밋 이후 새 조회에서 비대상 글이 없고 기준 글 삭제 후에도 남은 글이 중복되지 않는다.                      |
| 격리·장애                              | 사용자와 관리자 Swagger·경로 분리, 세션 만료, 서명 실패, 잘못 연결된 미디어 제외 및 페이지 보충을 확인한다.                                                   |

[기존 부하 테스트](../../../apps/backend/test/post-list-load.ts)에 회원 1만·글 10만 건, 팔로잉 0·1·50·1,000·9,999명 조건을 추가한다. 최근 글이 거의 없는 작성자, 특정 작성자 집중, 삭제 비율이 높은 경우를 나눠 첫 페이지와 깊은 페이지의 결과를 기준 SQL과 대조한다. 예열 후 SQL 실행 시간 중앙값(5회), HTTP p50·p95(20회), 동시 요청 30개의 연결 대기와 오류, `EXPLAIN (ANALYZE, BUFFERS)`를 기록한다. 기존 다섯 목록도 회귀 검증한다.

팔로잉이 적고 글이 드문 경우 최신 글 전체를 훑는 비용이 크면 관계별로 `posts_author_idx`에서 상위 `limit + 1`개씩 가져와 합치는 방식과 비교한다. 성능 개선을 위해 팔로잉 수나 탐색 기간을 임의로 제한하지 않는다. 측정 결과에 따라 인덱스 변경을 별도 검토한다.

## 구현 순서

설계 병합 후 최신 main에서 `feat/69-following-posts`를 분기한다. 사용자 API와 생성 계약, 단위·E2E·성능 검증을 함께 제출한다. 배포 후 사용자 경로 비인증 401, 관리자 경로 404와 Swagger 노출 범위를 확인하고 이슈를 닫는다.
