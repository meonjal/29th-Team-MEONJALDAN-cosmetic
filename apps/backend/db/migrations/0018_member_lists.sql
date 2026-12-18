-- 배포 실행기는 마이그레이션 전체를 트랜잭션 안에서 실행하므로 CONCURRENTLY를 사용할 수 없다.
-- 관계 쓰기 대기를 제한하고 시간 초과 시 전체를 롤백한다.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "user_follows_followers_recent_idx" ON "user_follows" USING btree ("followee_id","created_at" DESC NULLS LAST,"follower_id" DESC NULLS LAST);
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "user_follows_followings_recent_idx" ON "user_follows" USING btree ("follower_id","created_at" DESC NULLS LAST,"followee_id" DESC NULLS LAST);
