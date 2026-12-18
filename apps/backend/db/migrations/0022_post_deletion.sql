SET LOCAL lock_timeout = '5s';--> statement-breakpoint
SET LOCAL statement_timeout = '30s';--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_deleted_content_check" CHECK ("posts"."deleted_at" is null or "posts"."content" is null) NOT VALID;--> statement-breakpoint
COMMENT ON COLUMN posts.deleted_at IS '작성자 삭제 시각. NULL이면 공개, 삭제 시 본문을 비우고 북마크 식별을 위해 행은 유지한다.';--> statement-breakpoint
COMMENT ON TABLE storage_object_deletions IS '사용자가 제거한 프로필 사진 및 게시글 원본과 썸네일의 삭제 예약 및 재사용 방지 기록';--> statement-breakpoint
COMMENT ON COLUMN storage_object_deletions.object_key IS '프로필 사진, 게시글 원본 또는 영상 썸네일의 재사용 금지 저장소 키';
