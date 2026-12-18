# 물리 외래키 36개 제거와 애플리케이션 참조 무결성 설계

검토안 · 2026-12-18 · 기준 커밋 `a136cd3` · 사용자 API와 관리자 API가 같은 PostgreSQL을 사용한다.

## 결정과 범위

데이터 이관·초기화 순서와 스키마 변경의 결합을 줄이기 위해 물리 FK를 모두 제거한다. 관계의 의미, 기존 API 응답, 삭제 결과와 동의·감사 이력 정책은 유지한다. 신규 탈퇴·삭제 API, 소프트 삭제 도입, 데이터 보존 기한 변경은 범위 밖이다. PK, UNIQUE, CHECK, NOT NULL, 인덱스와 논리 관계 문서는 보존한다. 모든 FK의 ON UPDATE는 NO ACTION이다. 참조 대상 키는 불변으로 두고 키 재매핑은 격리 이관에서만 수행한다.

일부 FK 유지는 이관 시 순서 제약이 남고, 쓰기 후 배치로만 검사하면 오류가 사용자에게 노출된다. 선택한 방식은 정상 쓰기에서 같은 트랜잭션으로 검증하고 일괄 작업은 격리한 뒤 공개 직전에 검사하는 것이다. 직접 SQL과 구버전 서버는 이 보장을 우회할 수 있다. 운영 권한·배포 순서·감사까지 전환 범위에 포함한다.

## 운영 DB 기준 관계 목록

읽기 전용 동일 스냅샷에서 카탈로그와 36개 관계의 NOT EXISTS 검사 결과를 대조했다. 전부 검증 완료·즉시 검사 상태이며 참조 누락은 0건이다. 데이터가 없는 관계도 포함하므로 경합 검증은 별도다. 아래 삭제 열은 **부모 행 물리 삭제**를 기준으로 한다. A 20개(NO ACTION)와 R 3개(RESTRICT)는 참조가 하나라도 있으면 거절한다. C 13개(CASCADE)는 해당 자식 행을 같은 트랜잭션에서 삭제한다. 복합키는 열 순서대로 비교한다.

| 번호 | 자식 → 부모                                                                        | 삭제   | 쓰기 책임과 실패 처리                                                                                                  | 기존 제약 이름                                                |
| ---- | ---------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1    | `admin_login_histories.actor_id` → `admins.id`                                     | 차단 A | admin-auth 이력 기록 시 행위자가 있는 경우 관리자 확인. 시스템 행위의 NULL 유지                                        | `admin_login_histories_actor_id_admins_id_fk`                 |
| 2    | `admin_login_histories.admin_id` → `admins.id`                                     | 차단 A | admin-auth 대상 관리자가 확인된 경우만 ID 기록. 미확인 로그인 시도는 NULL 허용                                         | `admin_login_histories_admin_id_admins_id_fk`                 |
| 3    | `admin_sessions.admin_id` → `admins.id`                                            | 차단 A | admin-auth 세션 발급 시 활성 관리자 확인. 폐기·만료된 세션도 물리 삭제 전까지 참조 유지                                | `admin_sessions_admin_id_admins_id_fk`                        |
| 4    | `in_app_notifications.actor_user_id` → `users.id`                                  | 정리 C | 알림 생성 시 활동 트랜잭션의 행위자와 일치해야 함. 본인 알림 제외                                                      | `in_app_notifications_actor_user_id_users_id_fk`              |
| 5    | `in_app_notifications.comment_id` → `post_comments.id`                             | 정리 C | 댓글 알림만 같은 글에 속한 새 댓글 ID 사용. 나머지는 NULL                                                              | `in_app_notifications_comment_id_post_comments_id_fk`         |
| 6    | `in_app_notifications.post_id` → `posts.id`                                        | 정리 C | 팔로우 외 유형은 해당 활동의 글 ID 필수. 팔로우는 NULL                                                                 | `in_app_notifications_post_id_posts_id_fk`                    |
| 7    | `in_app_notifications.recipient_user_id` → `users.id`                              | 정리 C | 설정과 회원을 일괄 조인하여 수신자 확정. 원본 작성자·팔로우 관계에서 유도                                              | `in_app_notifications_recipient_user_id_users_id_fk`          |
| 8    | `media_uploads.user_id` → `users.id`                                               | 차단 A | post-media 업로드 예약 저장 시 회원 확인. 외부 저장소 호출과 트랜잭션 분리                                             | `media_uploads_user_id_users_id_fk`                           |
| 9    | `notification_settings.user_id` → `users.id`                                       | 정리 C | 가입 Tx에서 신규 회원당 한 행 생성. 기존 회원 설정 변경은 버전 검사 유지                                               | `notification_settings_user_id_users_id_fk`                   |
| 10   | `post_bookmarks.post_id` → `posts.id`                                              | 차단 A | 북마크 추가 시 글 확인. 없으면 POST_NOT_FOUND                                                                          | `post_bookmarks_post_fk`                                      |
| 11   | `post_bookmarks.user_id` → `users.id`                                              | 차단 A | 북마크 추가 시 인증 회원 확인. 해제의 멱등성 유지                                                                      | `post_bookmarks_user_fk`                                      |
| 12   | `post_comments.post_id` → `posts.id`                                               | 차단 A | 댓글 등록 시 글 확인. 없으면 기존 댓글 도메인의 글 없음 오류                                                           | `post_comments_post_fk`                                       |
| 13   | `post_comments.user_id` → `users.id`                                               | 차단 A | 댓글 작성자와 인증 회원 일치 확인                                                                                      | `post_comments_user_id_users_id_fk`                           |
| 14   | `post_likes.post_id` → `posts.id`                                                  | 차단 A | 좋아요 등록 시 글 확인. 없으면 POST_NOT_FOUND                                                                          | `post_likes_post_fk`                                          |
| 15   | `post_likes.user_id` → `users.id`                                                  | 차단 A | 좋아요 등록 시 인증 회원 확인. 취소 시 해당 알림도 같은 Tx에서 제거                                                    | `post_likes_user_id_users_id_fk`                              |
| 16   | `post_media.media_upload_id` → `media_uploads.id`                                  | 차단 A | 게시 시 본인 업로드를 ID 순으로 잠금. 상태·만료·첨부 성공 건수 확인                                                    | `post_media_media_upload_id_media_uploads_id_fk`              |
| 17   | `post_media.post_id` → `posts.id`                                                  | 차단 A | 게시 Tx에서 새 글 ID로만 미디어 연결                                                                                   | `post_media_post_id_posts_id_fk`                              |
| 18   | `post_product_tags.post_id` → `posts.id`                                           | 차단 A | 게시 Tx에서 새 글 ID로만 태그 저장                                                                                     | `post_product_tags_post_id_posts_id_fk`                       |
| 19   | `post_product_tags.product_variant_id` → `product_variants.id`                     | 차단 R | 연결형은 활성 옵션·상품·브랜드 스냅샷 검증. 기존 NULL 허용 규칙 유지                                                   | `post_product_tags_product_variant_id_product_variants_id_fk` |
| 20   | `post_topics.interest_id` → `interests.id`                                         | 차단 A | 게시 시 관심사 전체 잠금·대조. 하나라도 없으면 POST_TOPIC_NOT_FOUND                                                    | `post_topics_interest_fk`                                     |
| 21   | `post_topics.post_id` → `posts.id`                                                 | 정리 C | 게시 Tx에서 새 글 ID 사용. 글 물리 삭제 시 주제 연결만 정리                                                            | `post_topics_post_fk`                                         |
| 22   | `posts.user_id` → `users.id`                                                       | 차단 A | 게시 요청의 작성 회원 확인                                                                                             | `posts_user_id_users_id_fk`                                   |
| 23   | `product_categories.parent_id,product_type` → `product_categories.id,product_type` | 차단 A | 루트만 parent_id가 NULL. 하위 생성 시 부모 배타 잠금 후 활성·상품 없음·최대 3단계 검사, 유형 상속. 부모·유형 변경 금지 | `product_categories_parent_type_fk`                           |
| 24   | `product_images.product_id` → `products.id`                                        | 차단 A | 상품 등록 Tx에서 새 상품 ID로 이미지 저장                                                                              | `product_images_product_id_products_id_fk`                    |
| 25   | `product_variants.product_id` → `products.id`                                      | 차단 A | 상품 등록 Tx에서 새 상품 ID로 옵션 저장                                                                                | `product_variants_product_id_products_id_fk`                  |
| 26   | `products.brand_id` → `brands.id`                                                  | 차단 A | 상품 등록 시 브랜드 잠금. 없으면 ProductBrandMissing                                                                   | `products_brand_fk`                                           |
| 27   | `products.category_id` → `product_categories.id`                                   | 차단 A | 상품 등록 시 카테고리 공유 잠금 후 별도 문장으로 활성·말단 여부 확인. 하위 분류 추가와 직렬화                          | `products_category_id_product_categories_id_fk`               |
| 28   | `social_accounts.user_id` → `users.id`                                             | 정리 C | auth 신규 가입의 회원 ID 또는 검증된 기존 회원만 연결. 제공자 중복 방지 유지                                           | `social_accounts_user_id_fkey`                                |
| 29   | `user_consents.user_id` → `users.id`                                               | 정리 C | 가입 Tx에서 같은 회원 ID로 동의 저장. 기존 보존 정책 유지                                                              | `user_consents_user_id_fkey`                                  |
| 30   | `user_follows.followee_id` → `users.id`                                            | 정리 C | 팔로우 대상 확인. 없으면 FollowTargetNotFound                                                                          | `user_follows_followee_fk`                                    |
| 31   | `user_follows.follower_id` → `users.id`                                            | 정리 C | 요청 회원 확인. 없으면 FollowerNotFound. 자기 팔로우 금지 유지                                                         | `user_follows_follower_fk`                                    |
| 32   | `user_interests.interest_id` → `interests.id`                                      | 차단 R | 프로필 저장 전에 관심사 전체 잠금·대조. 실패 시 InvalidProfile의 interestIds                                           | `user_interests_interest_fk`                                  |
| 33   | `user_interests.user_id` → `users.id`                                              | 정리 C | 잠근 프로필 소유자의 관심사 연결만 교체                                                                                | `user_interests_user_id_fkey`                                 |
| 34   | `user_preferred_brands.brand_id` → `brands.id`                                     | 차단 R | 프로필 저장 전에 브랜드 전체 잠금·대조. 실패 시 InvalidProfile의 preferredBrandIds                                     | `user_preferred_brands_brand_fk`                              |
| 35   | `user_preferred_brands.user_id` → `users.id`                                       | 정리 C | 잠근 프로필 소유자의 브랜드만 교체. 미전달은 유지, 빈 목록은 해제                                                      | `user_preferred_brands_user_id_fkey`                          |
| 36   | `user_sessions.user_id` → `users.id`                                               | 정리 C | auth 세션 발급·재발급 시 회원 확인. 가입 시 같은 Tx의 신규 ID 재사용                                                   | `user_sessions_user_id_fkey`                                  |

## 쓰기와 삭제를 함께 설계하는 방법

### 정상 요청

잠금과 재조회는 PostgreSQL 17의 [행 잠금 충돌 규칙](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS)과 [문장별 스냅샷 규칙](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)을 따른다.

- [백엔드 규칙](../../../apps/backend/AGENTS.md)에 따라 업무별 Tx가 조율하고 각 CommandPort의 영속성 어댑터가 TransactionHost의 같은 연결로 검사·잠금·저장을 담당한다. 다른 업무를 호출할 때는 공개 계약을 사용한다. 삭제자가 자식 업무 각각을 호출해 순환 의존을 만들지 않도록 삭제 어댑터의 참조 검사는 같은 DB에서 EXISTS로만 수행한다. QueryPort, 외부 API, R2 호출은 트랜잭션 밖에 둔다. 단일 INSERT였던 경로도 검사와 쓰기가 나뉘면 명시적 Tx로 감싼다.
- 같은 Tx에서 생성한 부모는 반환 ID를 사용한다. 기존 부모는 실제 저장 직전에 검증한다. 인증 토큰이나 이전 화면의 선택값은 존재 증명이 아니다. 권한·활성 상태가 필요한 경우 별도로 확인한다. 목록은 기존 중복 규칙을 먼저 적용하고 요청 고유 ID 집합과 조회 결과를 대조한다. 실패하면 프로필 교체, 미디어 연결, 알림 등 앞선 쓰기까지 전부 롤백한다.
- 온라인 물리 삭제가 있는 부모는 현재 브랜드·관심사다. 참조를 추가하거나 교체하는 모든 경로는 해당 부모를 FOR SHARE로 잠근다. 삭제자는 동일 부모를 FOR UPDATE로 잠근 **다음 별도 SQL 문장**으로 자식을 검사한다. READ COMMITTED에서 대기 중 커밋된 자식을 새 스냅샷으로 보기 위해서다. 행이 없으면 기존 NotFound, 사용 중이면 InUse, 그 외에만 삭제한다. 단순 선조회나 잠금과 자식 확인을 한 문장으로 합치는 방식은 피한다.
- 브랜드 삭제는 26·34, 관심사 삭제는 20·32 중 하나라도 있으면 각각 BrandInUse, InterestInUse다. 상태·노출 여부에 관계없이 모든 참조를 센다. 생성이 먼저 잠그면 삭제가 기다린 뒤 거절된다. 삭제가 먼저 완료되면 생성은 없는 부모 오류를 반환한다. 상대가 롤백하면 다시 확인한 상태에서 진행한다.
- 같은 종류의 부모는 ID 오름차순으로 잠근다. 여러 종류가 겹치는 쓰기는 회원 → 관심사 → 브랜드 → 카테고리 → 상품 → 옵션 → 업로드 순서를 기준으로 필요한 것만 잠근다. 현재 게시 경로의 미디어 선잠금과 다중 테이블 조인 잠금은 분리·재정렬한다. 옵션에서 상위 ID를 먼저 찾았다면 잠금 뒤 연결과 활성 상태를 재검사한다. 기존 프로필·미디어의 배타 잠금은 유지한다. 교착·직렬화 실패는 Tx 전체 롤백 후 외부 부작용 없는 작업만 최대 2회 재시도하고, 잠금 시간 초과는 참조 없음으로 변환하지 않는다.
- 나머지 부모는 온라인 삭제와 키 변경을 허용하지 않는 전제에서 같은 Tx의 존재 확인 또는 부모 기반 INSERT SELECT로 처리한다. 비활성화와 충돌하는 경로는 상태 행도 공유 잠금한다. 신규 온라인 삭제 기능은 모든 역참조 쓰기에 동일한 부모 잠금 규약과 경합 테스트를 먼저 적용해야 한다. 특히 회원 대량 알림은 회원 삭제가 정지된 전제에 의존한다.
- 알림은 [현재 일괄 등록](../../../apps/backend/src/in-app-notification/infra-persistence/command/notification-command.adapter.ts)을 유지한다. 팔로워마다 쿼리하지 않는다. 활동에서 수신 후보를 만든 뒤 회원·설정과 대조한다. 후보가 없거나 수신 거부이면 정상 0건, 후보 회원이나 설정이 누락되면 해당 수신자를 제외하고 누락 건수를 운영 경보로 보낸다. 누락 설정을 임의로 생성하지 않는다. 팔로워 한 명의 설정 누락이 게시를 막지 않도록 한 설계다. 실제 알림 저장 SQL 실패 시에는 기존대로 활동까지 롤백한다. 후보 검증과 삽입은 같은 문장 스냅샷에서 실행한다. 중복 무시·본인 제외·취소·30일 만료 규칙은 유지한다.
- 23503에 의존하는 9개 어댑터는 브랜드, 관심사, 상품, 프로필, 팔로우, 게시, 좋아요, 북마크, 댓글이다. 표의 오류를 직접 발생시키고 기존 HTTP 상태·오류 코드·필드·우선순위를 계약 테스트로 고정한다. 회원 인증이 무효라면 기존 인증 실패로 처리한다. 예상하지 못한 내부 누락은 일반화된 서버 오류로 응답하고 원시 ID를 사용자에게 노출하지 않는다. 중복 키 등 다른 DB 오류 변환은 유지한다.

### 부모별 삭제와 운영 도구

운영 중 일반 앱 역할은 허용된 삭제만 수행한다. 실제 권한과 역할 상속·소유권을 확인하고 앱 역할에서 임의 TRUNCATE, 불필요한 부모 DELETE와 키 갱신 권한을 제한한다. 배치·시드·관리자 복구 도구까지 쓰기 주체를 목록화한다. 온라인 삭제가 없는 부모의 물리 삭제는 쓰기를 정지한 유지보수 작업으로만 지원한다.

| 부모                             | 먼저 차단할 참조 번호 | 차단이 없을 때만 같은 Tx에서 정리                                          |
| -------------------------------- | --------------------- | -------------------------------------------------------------------------- |
| users                            | 8, 11, 13, 15, 22     | 4, 7, 9, 28, 29, 30, 31, 33, 35, 36. 양방향 팔로우와 양쪽 알림을 모두 포함 |
| posts                            | 10, 12, 14, 17, 18    | 6, 21                                                                      |
| post_comments                    | 없음                  | 5                                                                          |
| admins                           | 1, 2, 3               | 없음                                                                       |
| brands / interests               | 각각 26·34 / 20·32    | 없음                                                                       |
| product_categories               | 23, 27                | 없음                                                                       |
| products                         | 24, 25                | 없음                                                                       |
| product_variants / media_uploads | 각각 19 / 16          | 없음                                                                       |

차단 참조가 있으면 정리까지 실행하지 않는다. 허용 시 자식 정리 후 부모를 지우고 영향 건수와 잔여 참조를 확인한 뒤 커밋한다. 부모 삭제가 실패하면 자식도 복원된다. FK 밖의 storage_object_deletions.user_id는 사진 제거 시점의 소유자 기록이므로 정리하지 않는다. signup_consents와 retired_profile_photos는 뷰라서 중복 검사하지 않는다.

## 이관·초기화와 이상 탐지

1. 단일 관계 목록에 번호, 양쪽 테이블·열, NULL 조건, 삭제 동작, 소유 업무, 복원용 원래 제약 이름을 저장한다. 동적 검사 SQL은 이 고정 목록에서 생성한다. FK 제거 후 빈 카탈로그를 검사해 정상으로 오판하지 않도록 목록 누락·중복을 CI에서 실패시킨다.
2. 로컬·테스트는 환경과 대상 DB를 확인한 뒤 선택 초기화를 허용한다. 부모만 비우면 남는 자식을 미리 보여 주고 함께 정리하거나 재적재하도록 한다. 운영 이관 범위는 검증 도구와 운영 절차까지다. 무중단 복제와 트래픽 전환 자동화는 제외한다. 별도 권한으로 백업·복구를 리허설하고, 점검 시간에 양 API·배치 쓰기를 멈추고 진행 중 Tx를 소진한 뒤 최종 원본을 확보한다. 이를 격리 DB에 임의 순서로 전량 적재한다. 검증 실패 시 원본에서 서비스를 재개한다. FK만 제거하는 배포에는 데이터 재적재가 필요 없다. 검증 전의 이관 대상에는 읽기 트래픽도 보내지 않는다.
3. 같은 읽기 스냅샷에서 관계별로 자식 키가 모두 존재하고 일치하는 부모가 없는 행을 센다. 23은 parent_id가 있는 경우 ID와 유형을 함께 비교한다. 1·2·5·6·19의 허용된 NULL은 제외한다. 별도로 회원당 설정 정확히 1건, 댓글 알림의 글·행위자 일치, 카테고리 순환, 미디어 소유자 일치도 검사한다. 전체 초기화에서는 원본·대상 건수와 의도한 제외 목록까지 대조한다. 모두 0건의 위반일 때만 공개한다.
4. 배포·이관 직후 및 매일 한 번 동일 검사를 실행한다. 검사 실패·미실행과 불일치 1건 이상을 구분해 운영 경보를 낸다. 관계 번호·건수·실행 시각을 기록하고 상세 키는 제한된 진단 기록에만 남긴다. 임의 삭제·기본값 덮어쓰기는 금지한다. 관련 쓰기를 중지하고 원본 복원 또는 승인된 재매핑 후 재검사한다. 사용자 세션은 회원이 없으면 인증을 거절한다. 감사 이력은 보존한다.

## 전환 순서와 복구

1. 기존 FK가 있는 상태에서 관계 목록, 감사 검사, 기존 실패 응답과 삭제 동작을 테스트로 고정한다. 자식 참조 조회의 인덱스와 실행 계획을 확인한다. 필요한 인덱스는 별도 선행 변경으로 추가한다.
2. **첫 릴리스**는 FK를 유지한 채 모든 쓰기·삭제 보호와 운영 도구를 배포한다. 사용자·관리자 양쪽 및 배치가 새 버전인지 확인한다. 기존 FK 예외 변환은 이 기간에만 안전망으로 남긴다. 기존 CASCADE가 누락된 구현을 숨길 수 있으므로 FK가 없는 별도 테스트 DB에서도 동일 시나리오를 실행한다.
3. **두 번째 릴리스**에서만 Drizzle 정의와 새 마이그레이션·메타데이터를 함께 변경한다. 기존 SQL은 보존한다. 직전 백업과 정확한 제약 정의를 보관한다. 쓰기 중지 후 목록과 실제 36개가 일치하고 누락 0건일 때만 단일 Tx에서 이름을 명시해 삭제한다. 잠금 시간 초과·목록 차이는 전체 중단한다. PK·UNIQUE·CHECK·NOT NULL·인덱스 유지, 물리 FK 0개, 감사 통과와 양 API 상태를 확인한 뒤 재개한다. 이 시점부터 새 FK 추가를 CI에서 차단한다. 운영 가이드와 ADR에 정책을 반영한다.
4. 배포 실패 시 서버만 되돌려도 DB 변경은 남는다. 즉시 복귀 가능한 버전은 첫 릴리스까지다. 그 이전으로 복귀하려면 쓰기 중지 → 감사·복구 → 원래 이름·열 순서·삭제 동작으로 36개 복원 → 전부 검증 → 구버전 전환 순서를 지킨다. 복원용 신규 마이그레이션과 Drizzle 상태를 맞추고 복원 리허설까지 수행한다.

## 구현 완료 판정

- 36개 각각 정상 참조, 없는 부모, 부모 물리 삭제를 FK 유무 두 환경에서 검증한다. 외부에 없는 경로는 유지보수 도구로 검증한다. A/R 23개는 부모·자식 보존, C 13개는 대상만 삭제한다. 혼합 참조가 있는 회원·글은 차단 시 정리 0건을 확인한다.
- [상품 E2E](../../../apps/backend/test/product.e2e-spec.ts)의 직접 SQL 23503 기대값은 앱의 유형 불일치 거절과 격리 DB의 SQL 우회 후 감사 검출 테스트로 분리한다. 잘못된 행 하나를 각 관계에 주입해 해당 번호가 정확히 검출되는지 확인한다. NULL 허용, 루트, 동일 유형과 다른 유형, 빈 목록·중복·마지막 ID만 누락된 목록을 포함한다.
- 독립 연결 두 개로 브랜드 삭제 대 상품·선호 브랜드 등록, 관심사 삭제 대 프로필·글 등록의 양쪽 선점 순서와 롤백을 재현한다. 임의 대기 대신 잠금 획득 지점에서 동기화한다. 교차 팔로우, 역순 ID 목록, 알림 설정 누락, 대량 수신자와 취소 재시도도 검사한다. 모든 종료 상태에서 고아 0건과 기존 응답을 확인한다.
- 빈 DB 설치·기존 DB 업그레이드·역순 이관·의도적 누락으로 공개 차단·복구를 PostgreSQL 17에서 검증한다. 전체 백엔드 E2E와 API 계약 검사, 양 API의 대표 쓰기 지연·잠금 대기·쿼리 수를 전환 전후 비교한다. 구체적인 포트 이름과 감사 실행 도구는 구현 단계에서 정한다.
