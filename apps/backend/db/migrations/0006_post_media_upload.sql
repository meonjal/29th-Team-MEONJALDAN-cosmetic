SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "media_uploads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"media_type" text NOT NULL,
	"content_type" text NOT NULL,
	"file_size" bigint NOT NULL,
	"temp_key" text NOT NULL,
	"staged_keys" text[] DEFAULT '{}' NOT NULL,
	"object_key" text,
	"thumbnail_object_key" text,
	-- 최대 5천만 화소
	-- squawk-ignore prefer-bigint-over-int
	"width" integer,
	-- 최대 5천만 화소
	-- squawk-ignore prefer-bigint-over-int
	"height" integer,
	-- 최대 10000ms
	-- squawk-ignore prefer-bigint-over-int
	"duration_ms" integer,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"cleaned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_uploads_temp_key_unique" UNIQUE("temp_key"),
	CONSTRAINT "media_uploads_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "media_upload_status_check" CHECK ("media_uploads"."status" in ('PENDING','READY','ATTACHED','FAILED','EXPIRED')),
	CONSTRAINT "media_upload_format_check" CHECK (("media_uploads"."media_type" = 'IMAGE' and "media_uploads"."content_type" in ('image/png','image/jpeg','image/webp') and "media_uploads"."file_size" between 1 and 10485760) or ("media_uploads"."media_type" = 'VIDEO' and "media_uploads"."content_type" in ('video/mp4','video/quicktime') and "media_uploads"."file_size" between 1 and 52428800)),
	CONSTRAINT "media_upload_ready_check" CHECK ("media_uploads"."status" not in ('READY','ATTACHED') or
 ("media_uploads"."object_key" is not null and "media_uploads"."object_key" <> "media_uploads"."temp_key" and "media_uploads"."width" is not null and "media_uploads"."width" > 0 and "media_uploads"."height" is not null and "media_uploads"."height" > 0 and
 (("media_uploads"."media_type" = 'IMAGE' and "media_uploads"."duration_ms" is null and "media_uploads"."thumbnail_object_key" is null) or
 ("media_uploads"."media_type" = 'VIDEO' and "media_uploads"."duration_ms" is not null and "media_uploads"."duration_ms" between 1 and 10000 and "media_uploads"."thumbnail_object_key" is not null))))
);
--> statement-breakpoint
ALTER TABLE "media_uploads" ADD CONSTRAINT "media_uploads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_upload_owner_idx" ON "media_uploads" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "media_upload_expiry_idx" ON "media_uploads" USING btree ("expires_at") WHERE "media_uploads"."cleaned_at" is null;
