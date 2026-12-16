SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '5s';
--> statement-breakpoint
-- 기존 화장품 및 소품 분류는 COSMETIC으로 보존하고, 새 행에는 명시적인 종류를 요구한다.
ALTER TABLE "product_categories" ADD COLUMN "product_type" text NOT NULL DEFAULT 'COSMETIC';
--> statement-breakpoint
-- 이 트랜잭션에서만 사용한 기존 행 채우기용 기본값을 제거한다.
-- squawk-ignore ban-drop-default
ALTER TABLE "product_categories" ALTER COLUMN "product_type" DROP DEFAULT;
--> statement-breakpoint
-- 부모 종류까지 검증할 복합 외래 키의 참조 대상이다. 작은 분류 마스터만 잠그고 5초 초과 시 롤백한다.
-- squawk-ignore disallowed-unique-constraint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_id_type" UNIQUE("id","product_type");
--> statement-breakpoint
-- 분류 마스터에만 적용하고 같은 트랜잭션에서 기존 행까지 검증한다.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_type_check" CHECK ("product_categories"."product_type" in ('COSMETIC','DEVICE'));
--> statement-breakpoint
-- 기존 외래 키를 해제하기 전에 모든 부모와 자식의 종류가 동일한지 검증한다.
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_type_fk" FOREIGN KEY ("parent_id","product_type") REFERENCES "public"."product_categories"("id","product_type") ON DELETE no action ON UPDATE no action NOT VALID;
--> statement-breakpoint
-- 소규모 분류 마스터의 검증이 끝나야 기존 외래 키를 교체할 수 있다.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE "product_categories" VALIDATE CONSTRAINT "product_categories_parent_type_fk";
--> statement-breakpoint
-- 위 복합 외래 키가 기존 부모 참조 무결성까지 보장한다.
-- squawk-ignore ban-drop-constraint
ALTER TABLE "product_categories" DROP CONSTRAINT "product_categories_parent_fk";
--> statement-breakpoint
INSERT INTO product_categories (id, parent_id, name, product_type, sort_order) VALUES
  ('a180a1ac-7554-4e0f-ae3a-000000000084', NULL, '뷰티 디바이스', 'DEVICE', 120),
  ('a180a1ac-7554-4e0f-ae3a-000000000085', 'a180a1ac-7554-4e0f-ae3a-000000000084', '피부 관리기', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000086', 'a180a1ac-7554-4e0f-ae3a-000000000085', 'LED 마스크', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000087', 'a180a1ac-7554-4e0f-ae3a-000000000085', '고주파 관리기', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000088', 'a180a1ac-7554-4e0f-ae3a-000000000085', '초음파 관리기', 'DEVICE', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000089', 'a180a1ac-7554-4e0f-ae3a-000000000085', '미세전류 관리기', 'DEVICE', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000090', 'a180a1ac-7554-4e0f-ae3a-000000000085', '갈바닉 관리기', 'DEVICE', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000091', 'a180a1ac-7554-4e0f-ae3a-000000000085', '피부 마사지기', 'DEVICE', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000092', 'a180a1ac-7554-4e0f-ae3a-000000000084', '클렌징 기기', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000093', 'a180a1ac-7554-4e0f-ae3a-000000000092', '진동 클렌저', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000094', 'a180a1ac-7554-4e0f-ae3a-000000000092', '실리콘 클렌저', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000095', 'a180a1ac-7554-4e0f-ae3a-000000000092', '모공 관리기', 'DEVICE', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000096', 'a180a1ac-7554-4e0f-ae3a-000000000084', '헤어 기기', 'DEVICE', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000097', 'a180a1ac-7554-4e0f-ae3a-000000000096', '헤어 드라이어', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000098', 'a180a1ac-7554-4e0f-ae3a-000000000096', '고데기', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000099', 'a180a1ac-7554-4e0f-ae3a-000000000096', '헤어 스타일러', 'DEVICE', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000100', 'a180a1ac-7554-4e0f-ae3a-000000000096', '두피 마사지기', 'DEVICE', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000101', 'a180a1ac-7554-4e0f-ae3a-000000000084', '바디 기기', 'DEVICE', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000102', 'a180a1ac-7554-4e0f-ae3a-000000000101', '바디 마사지기', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000103', 'a180a1ac-7554-4e0f-ae3a-000000000101', '제모기', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000104', 'a180a1ac-7554-4e0f-ae3a-000000000084', '네일 기기', 'DEVICE', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000105', 'a180a1ac-7554-4e0f-ae3a-000000000104', 'UV/LED 네일 램프', 'DEVICE', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000106', 'a180a1ac-7554-4e0f-ae3a-000000000104', '네일 드릴', 'DEVICE', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000107', 'a180a1ac-7554-4e0f-ae3a-000000000084', '기타 기기', 'DEVICE', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000108', 'a180a1ac-7554-4e0f-ae3a-000000000107', '기타 뷰티 디바이스', 'DEVICE', 10);
