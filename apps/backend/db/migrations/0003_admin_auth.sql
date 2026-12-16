SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "admin_login_histories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admin_id" uuid,
	"actor_id" uuid,
	"result" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admin_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "admin_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "admins" (
	"id" uuid PRIMARY KEY NOT NULL,
	"login_id" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
  -- 실패 횟수는 CHECK로 0~5만 허용한다.
  -- squawk-ignore prefer-bigint-over-int
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"password_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_login_id_unique" UNIQUE("login_id"),
	CONSTRAINT "admins_login_id_check" CHECK ("admins"."login_id" ~ '^[a-z0-9._-]{1,50}$'),
	CONSTRAINT "admins_name_check" CHECK (length(trim("admins"."name")) between 1 and 50),
	CONSTRAINT "admins_state_check" CHECK (("admins"."status" = 'ACTIVE' AND "admins"."failed_login_count" BETWEEN 0 AND 4) OR ("admins"."status" = 'LOCKED' AND "admins"."failed_login_count" = 5) OR ("admins"."status" = 'DISABLED' AND "admins"."failed_login_count" = 0))
);
--> statement-breakpoint
ALTER TABLE "admin_login_histories" ADD CONSTRAINT "admin_login_histories_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_login_histories" ADD CONSTRAINT "admin_login_histories_actor_id_admins_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_history_admin_idx" ON "admin_login_histories" USING btree ("admin_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_history_created_idx" ON "admin_login_histories" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_idx" ON "admin_sessions" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_expiry_idx" ON "admin_sessions" USING btree ("expires_at");