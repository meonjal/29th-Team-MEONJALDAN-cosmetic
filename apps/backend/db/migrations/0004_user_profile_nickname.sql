SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- Drizzle의 마이그레이션 트랜잭션에서는 CONCURRENTLY를 사용할 수 없다.
-- 쓰기 차단이 길어지지 않도록 5초 내 완료되지 않으면 전체 변경을 취소한다.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX "users_nickname_lower_unique" ON "users" USING btree (lower("nickname" COLLATE "C"));
