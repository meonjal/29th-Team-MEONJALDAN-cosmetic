-- 배포 실행기는 트랜잭션 안에서 동작해 CONCURRENTLY를 사용할 수 없다.
-- 북마크 쓰기가 오래 대기하지 않도록 제한을 초과하면 마이그레이션을 롤백한다.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "post_bookmarks_recent_idx" ON "post_bookmarks" USING btree ("user_id","created_at" DESC NULLS LAST,"post_id" DESC NULLS LAST);
