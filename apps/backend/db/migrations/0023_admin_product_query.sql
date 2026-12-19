-- 배포 실행기의 단일 트랜잭션에서 잠금 대기와 인덱스 생성 시간을 제한한다.
SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX "products_recent_idx" ON "products" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
