SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "post_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"sort_order" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"media_upload_id" uuid NOT NULL,
	CONSTRAINT "post_media_media_upload_id_unique" UNIQUE("media_upload_id"),
	CONSTRAINT "post_media_position" UNIQUE("post_id","sort_order"),
	CONSTRAINT "post_media_order_check" CHECK ("post_media"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "post_product_tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"sort_order" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"product_variant_id" uuid,
	"brand_name" text NOT NULL,
	"product_name" text NOT NULL,
	"variant_name" text,
	CONSTRAINT "post_tags_position" UNIQUE("post_id","sort_order"),
	CONSTRAINT "post_tags_variant" UNIQUE("post_id","product_variant_id"),
	CONSTRAINT "post_tags_order_check" CHECK ("post_product_tags"."sort_order" >= 0),
	CONSTRAINT "post_tags_names_check" CHECK (length(btrim("post_product_tags"."brand_name")) between 1 and 40 and length(btrim("post_product_tags"."product_name")) between 1 and 200 and ("post_product_tags"."variant_name" is null or length(btrim("post_product_tags"."variant_name")) between 1 and 100))
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"content" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posts_content_check" CHECK (length(btrim("posts"."content")) between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_media_upload_id_media_uploads_id_fk" FOREIGN KEY ("media_upload_id") REFERENCES "public"."media_uploads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_product_tags" ADD CONSTRAINT "post_product_tags_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_product_tags" ADD CONSTRAINT "post_product_tags_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_tags_variant_idx" ON "post_product_tags" USING btree ("product_variant_id","post_id");--> statement-breakpoint
CREATE INDEX "posts_author_idx" ON "posts" USING btree ("user_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "posts_recent_idx" ON "posts" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);