-- 배포 실행기의 단일 트랜잭션에서 잠금 대기와 인덱스 생성 시간을 제한한다.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "post_comments_active_author_idx" ON "post_comments" USING btree ("user_id","post_id") WHERE "post_comments"."deleted_at" IS NULL;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "user_consents_recent_idx" ON "user_consents" USING btree ("accepted_at" DESC NULLS LAST,"user_id" DESC NULLS LAST);
