SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "post_likes" (
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_likes_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_post_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
COMMENT ON TABLE post_likes IS '게시글 좋아요. 한 회원은 같은 게시글에 한 번만 등록할 수 있다.';
--> statement-breakpoint
COMMENT ON COLUMN post_likes.post_id IS '좋아요 대상 게시글 식별자. posts.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_likes.user_id IS '좋아요를 등록한 회원 식별자. users.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_likes.created_at IS '좋아요 최초 등록 시각. 중복 요청으로 변경되지 않는다.';
