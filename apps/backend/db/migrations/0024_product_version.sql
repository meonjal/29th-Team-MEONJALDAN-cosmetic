SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '10s';
--> statement-breakpoint
-- 상수 기본값으로 테이블 재작성을 피하고, 같은 트랜잭션에서 기존 상품별 버전을 발급한다.
ALTER TABLE "products" ADD COLUMN "version" uuid DEFAULT '3ca4d426-28af-415d-b651-12ef64503ae6' NOT NULL;
--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "version" SET DEFAULT gen_random_uuid();
--> statement-breakpoint
UPDATE "products" SET "version" = DEFAULT WHERE "version" = '3ca4d426-28af-415d-b651-12ef64503ae6';
--> statement-breakpoint
COMMENT ON COLUMN "products"."version" IS '관리자 상품 편집 버전. 상품 정보, 상태, 옵션 또는 사진이 변경되면 새 UUID를 발급한다.';
