SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- 활성 본문은 상태 제약으로 보호하며 삭제된 행만 NULL이다.
-- squawk-ignore ban-drop-not-null
ALTER TABLE "post_comments" ALTER COLUMN "content" DROP NOT NULL;--> statement-breakpoint
-- 댓글 한 건의 편집 횟수이며 알림 설정 버전과 동일한 범위를 쓴다.
-- squawk-ignore prefer-bigint-over-int
ALTER TABLE "post_comments" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "post_comments" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
-- 트랜잭션 마이그레이션에서 대기 시간을 제한한다.
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "post_comments_active_idx" ON "post_comments" USING btree ("post_id","created_at","id") WHERE "post_comments"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_version_check" CHECK ("post_comments"."version" >= 1) NOT VALID;--> statement-breakpoint
ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_state_check" CHECK (("post_comments"."deleted_at" IS NULL) = ("post_comments"."content" IS NOT NULL)) NOT VALID;
--> statement-breakpoint
-- 단일 트랜잭션 배포에서 5초 이내 검증하지 못하면 전체 롤백한다.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE post_comments VALIDATE CONSTRAINT post_comments_version_check;
--> statement-breakpoint
-- 단일 트랜잭션 배포에서 5초 이내 검증하지 못하면 전체 롤백한다.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE post_comments VALIDATE CONSTRAINT post_comments_state_check;
--> statement-breakpoint
COMMENT ON COLUMN post_comments.version IS '댓글 편집 버전. 최초 1이며 본문 변경 시마다 1 증가한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.deleted_at IS '댓글 삭제 시각. NULL이면 활성 댓글이다.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.content IS '앞뒤 공백을 제거한 일반 텍스트 1~200 코드 포인트. 삭제하면 NULL이다.';
--> statement-breakpoint
DO $permissions$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cosmetic_svc') THEN
   GRANT UPDATE (version,deleted_at) ON post_comments TO cosmetic_svc;
 END IF;
END
$permissions$;
