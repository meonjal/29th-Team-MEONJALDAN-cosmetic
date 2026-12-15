SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
-- 순번과 원 단위 가격은 애플리케이션에서 0~2147483647로 제한한다.
CREATE TABLE "product_categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
  -- squawk-ignore prefer-bigint-over-int
	"sort_order" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_categories_sibling_name" UNIQUE NULLS NOT DISTINCT("parent_id","name"),
	CONSTRAINT "product_categories_parent_check" CHECK ("product_categories"."parent_id" <> "product_categories"."id"),
	CONSTRAINT "product_categories_name_check" CHECK (length(btrim("product_categories"."name")) between 1 and 100),
	CONSTRAINT "product_categories_order_check" CHECK ("product_categories"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"object_key" text NOT NULL,
  -- squawk-ignore prefer-bigint-over-int
	"sort_order" integer NOT NULL,
	CONSTRAINT "product_images_key" UNIQUE("product_id","object_key"),
	CONSTRAINT "product_images_order" UNIQUE("product_id","sort_order"),
	CONSTRAINT "product_images_order_check" CHECK ("product_images"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
  -- squawk-ignore prefer-bigint-over-int
	"price" integer,
	"is_default" boolean NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
  -- squawk-ignore prefer-bigint-over-int
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_variants_name" UNIQUE("product_id","name"),
	CONSTRAINT "product_variants_price_check" CHECK ("product_variants"."price" >= 0),
	CONSTRAINT "product_variants_name_check" CHECK (length(btrim("product_variants"."name")) between 1 and 100),
	CONSTRAINT "product_variants_order_check" CHECK ("product_variants"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"brand_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_brand_name" UNIQUE("brand_id","name"),
	CONSTRAINT "products_name_check" CHECK (length(btrim("products"."name")) between 1 and 200),
	CONSTRAINT "products_status_check" CHECK ("products"."status" in ('ACTIVE','INACTIVE','DISCONTINUED','DRAFT'))
);
--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."product_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_product_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."product_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_brand_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_variants_one_default" ON "product_variants" USING btree ("product_id") WHERE "product_variants"."is_default";--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category_id");
--> statement-breakpoint
INSERT INTO product_categories (id,parent_id,name,sort_order) VALUES
  ('a180a1ac-7554-4e0f-ae3a-000000000001', NULL, '스킨케어', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000002', 'a180a1ac-7554-4e0f-ae3a-000000000001', '토너·스킨', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000003', 'a180a1ac-7554-4e0f-ae3a-000000000001', '에센스·세럼·앰플', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000004', 'a180a1ac-7554-4e0f-ae3a-000000000001', '로션·에멀전', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000005', 'a180a1ac-7554-4e0f-ae3a-000000000001', '크림', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000006', 'a180a1ac-7554-4e0f-ae3a-000000000001', '아이케어', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000007', 'a180a1ac-7554-4e0f-ae3a-000000000001', '미스트', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000008', 'a180a1ac-7554-4e0f-ae3a-000000000001', '페이스 오일', 70),
  ('a180a1ac-7554-4e0f-ae3a-000000000009', 'a180a1ac-7554-4e0f-ae3a-000000000001', '스킨케어 패드', 80),
  ('a180a1ac-7554-4e0f-ae3a-000000000010', NULL, '마스크팩', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000011', 'a180a1ac-7554-4e0f-ae3a-000000000010', '시트 마스크', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000012', 'a180a1ac-7554-4e0f-ae3a-000000000010', '워시오프 팩', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000013', 'a180a1ac-7554-4e0f-ae3a-000000000010', '슬리핑 팩', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000014', 'a180a1ac-7554-4e0f-ae3a-000000000010', '부분 패치', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000015', NULL, '클렌징', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000016', 'a180a1ac-7554-4e0f-ae3a-000000000015', '클렌징 폼·젤', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000017', 'a180a1ac-7554-4e0f-ae3a-000000000015', '클렌징 오일', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000018', 'a180a1ac-7554-4e0f-ae3a-000000000015', '클렌징 밤', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000019', 'a180a1ac-7554-4e0f-ae3a-000000000015', '클렌징 워터', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000020', 'a180a1ac-7554-4e0f-ae3a-000000000015', '리무버', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000021', 'a180a1ac-7554-4e0f-ae3a-000000000015', '필링·스크럽', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000022', NULL, '선케어', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000023', 'a180a1ac-7554-4e0f-ae3a-000000000022', '선크림', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000024', 'a180a1ac-7554-4e0f-ae3a-000000000022', '선스틱', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000025', 'a180a1ac-7554-4e0f-ae3a-000000000022', '선쿠션', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000026', 'a180a1ac-7554-4e0f-ae3a-000000000022', '선스프레이', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000027', NULL, '메이크업', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000028', 'a180a1ac-7554-4e0f-ae3a-000000000027', '베이스 메이크업', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000029', 'a180a1ac-7554-4e0f-ae3a-000000000028', '프라이머·베이스', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000030', 'a180a1ac-7554-4e0f-ae3a-000000000028', '파운데이션', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000031', 'a180a1ac-7554-4e0f-ae3a-000000000028', '쿠션', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000032', 'a180a1ac-7554-4e0f-ae3a-000000000028', '컨실러', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000033', 'a180a1ac-7554-4e0f-ae3a-000000000028', '파우더·팩트', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000034', 'a180a1ac-7554-4e0f-ae3a-000000000028', '픽서', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000035', 'a180a1ac-7554-4e0f-ae3a-000000000027', '립 메이크업', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000036', 'a180a1ac-7554-4e0f-ae3a-000000000035', '틴트', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000037', 'a180a1ac-7554-4e0f-ae3a-000000000035', '립스틱', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000038', 'a180a1ac-7554-4e0f-ae3a-000000000035', '립글로스', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000039', 'a180a1ac-7554-4e0f-ae3a-000000000035', '립라이너', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000040', 'a180a1ac-7554-4e0f-ae3a-000000000027', '아이 메이크업', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000041', 'a180a1ac-7554-4e0f-ae3a-000000000040', '아이섀도우', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000042', 'a180a1ac-7554-4e0f-ae3a-000000000040', '아이라이너', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000043', 'a180a1ac-7554-4e0f-ae3a-000000000040', '마스카라', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000044', 'a180a1ac-7554-4e0f-ae3a-000000000040', '아이브로우', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000045', 'a180a1ac-7554-4e0f-ae3a-000000000027', '치크·윤곽', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000046', 'a180a1ac-7554-4e0f-ae3a-000000000045', '블러셔', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000047', 'a180a1ac-7554-4e0f-ae3a-000000000045', '쉐딩', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000048', 'a180a1ac-7554-4e0f-ae3a-000000000045', '하이라이터', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000049', NULL, '립케어', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000050', 'a180a1ac-7554-4e0f-ae3a-000000000049', '립밤', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000051', 'a180a1ac-7554-4e0f-ae3a-000000000049', '립 마스크', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000052', 'a180a1ac-7554-4e0f-ae3a-000000000049', '립 스크럽', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000053', NULL, '헤어케어', 70),
  ('a180a1ac-7554-4e0f-ae3a-000000000054', 'a180a1ac-7554-4e0f-ae3a-000000000053', '샴푸', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000055', 'a180a1ac-7554-4e0f-ae3a-000000000053', '린스·트리트먼트', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000056', 'a180a1ac-7554-4e0f-ae3a-000000000053', '헤어 에센스·오일', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000057', 'a180a1ac-7554-4e0f-ae3a-000000000053', '두피케어', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000058', 'a180a1ac-7554-4e0f-ae3a-000000000053', '스타일링', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000059', 'a180a1ac-7554-4e0f-ae3a-000000000053', '염색', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000060', NULL, '바디케어', 80),
  ('a180a1ac-7554-4e0f-ae3a-000000000061', 'a180a1ac-7554-4e0f-ae3a-000000000060', '바디워시', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000062', 'a180a1ac-7554-4e0f-ae3a-000000000060', '바디로션·크림', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000063', 'a180a1ac-7554-4e0f-ae3a-000000000060', '바디 오일', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000064', 'a180a1ac-7554-4e0f-ae3a-000000000060', '바디 스크럽', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000065', 'a180a1ac-7554-4e0f-ae3a-000000000060', '핸드케어', 50),
  ('a180a1ac-7554-4e0f-ae3a-000000000066', 'a180a1ac-7554-4e0f-ae3a-000000000060', '풋케어', 60),
  ('a180a1ac-7554-4e0f-ae3a-000000000067', 'a180a1ac-7554-4e0f-ae3a-000000000060', '데오도란트', 70),
  ('a180a1ac-7554-4e0f-ae3a-000000000068', NULL, '향수', 90),
  ('a180a1ac-7554-4e0f-ae3a-000000000069', 'a180a1ac-7554-4e0f-ae3a-000000000068', '향수', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000070', 'a180a1ac-7554-4e0f-ae3a-000000000068', '바디 미스트', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000071', 'a180a1ac-7554-4e0f-ae3a-000000000068', '헤어 퍼퓸', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000072', 'a180a1ac-7554-4e0f-ae3a-000000000068', '고체 향수', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000073', NULL, '네일', 100),
  ('a180a1ac-7554-4e0f-ae3a-000000000074', 'a180a1ac-7554-4e0f-ae3a-000000000073', '네일 컬러', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000075', 'a180a1ac-7554-4e0f-ae3a-000000000073', '네일 팁·스티커', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000076', 'a180a1ac-7554-4e0f-ae3a-000000000073', '네일 케어', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000077', 'a180a1ac-7554-4e0f-ae3a-000000000073', '네일 리무버', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000078', NULL, '뷰티 소품', 110),
  ('a180a1ac-7554-4e0f-ae3a-000000000079', 'a180a1ac-7554-4e0f-ae3a-000000000078', '브러시', 10),
  ('a180a1ac-7554-4e0f-ae3a-000000000080', 'a180a1ac-7554-4e0f-ae3a-000000000078', '퍼프·스펀지', 20),
  ('a180a1ac-7554-4e0f-ae3a-000000000081', 'a180a1ac-7554-4e0f-ae3a-000000000078', '화장솜', 30),
  ('a180a1ac-7554-4e0f-ae3a-000000000082', 'a180a1ac-7554-4e0f-ae3a-000000000078', '뷰러', 40),
  ('a180a1ac-7554-4e0f-ae3a-000000000083', 'a180a1ac-7554-4e0f-ae3a-000000000078', '메이크업 도구', 50);
