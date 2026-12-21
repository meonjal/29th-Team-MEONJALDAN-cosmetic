SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
SET LOCAL statement_timeout = '10s';
--> statement-breakpoint
-- 상수 기본값으로 테이블 재작성을 피하고, 같은 트랜잭션에서 기존 분류별 버전을 발급한다.
ALTER TABLE "product_categories" ADD COLUMN "version" uuid DEFAULT '9f36c96e-5238-4792-a8f0-b553581bccd3' NOT NULL;
--> statement-breakpoint
ALTER TABLE "product_categories" ALTER COLUMN "version" SET DEFAULT gen_random_uuid();
--> statement-breakpoint
UPDATE "product_categories" SET "version" = DEFAULT WHERE "version" = '9f36c96e-5238-4792-a8f0-b553581bccd3';
--> statement-breakpoint
COMMENT ON COLUMN "product_categories"."version" IS '관리자 상품 분류 편집 버전. 이름, 표시 순서 또는 자체 활성 설정 변경 시 새 UUID를 발급한다.';
