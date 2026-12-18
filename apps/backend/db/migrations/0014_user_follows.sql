SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "user_follows" (
	"follower_id" uuid NOT NULL,
	"followee_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_follows_pk" PRIMARY KEY("follower_id","followee_id"),
	CONSTRAINT "user_follows_not_self" CHECK ("user_follows"."follower_id" <> "user_follows"."followee_id")
);
--> statement-breakpoint
ALTER TABLE "user_follows" ADD CONSTRAINT "user_follows_follower_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_follows" ADD CONSTRAINT "user_follows_followee_fk" FOREIGN KEY ("followee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_follows_followee_idx" ON "user_follows" USING btree ("followee_id","follower_id");
--> statement-breakpoint
COMMENT ON TABLE user_follows IS '회원 간 단방향 팔로우 관계. 해제하거나 어느 한 회원을 삭제하면 관계도 삭제한다.';
--> statement-breakpoint
COMMENT ON COLUMN user_follows.follower_id IS '팔로우한 회원 식별자. users.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN user_follows.followee_id IS '팔로우 대상 회원 식별자. users.id를 참조하며 본인은 지정할 수 없다.';
--> statement-breakpoint
COMMENT ON COLUMN user_follows.created_at IS '현재 관계의 최초 등록 시각. 중복 요청 시 유지하고 재팔로우 시 새로 기록한다.';
