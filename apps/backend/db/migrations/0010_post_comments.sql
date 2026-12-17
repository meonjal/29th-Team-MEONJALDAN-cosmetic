SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "post_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_comments_content_check" CHECK (char_length("post_comments"."content") between 1 and 500 and "post_comments"."content" ~ '[^[:space:]]')
);
--> statement-breakpoint
ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_comments" ADD CONSTRAINT "post_comments_post_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "post_comments_post_idx" ON "post_comments" USING btree ("post_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
--> statement-breakpoint
COMMENT ON TABLE post_comments IS '게시글에 회원이 작성한 단일 계층 텍스트 댓글. 같은 회원의 반복 작성을 허용한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.id IS '댓글 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.post_id IS '댓글 대상 게시글 식별자. posts.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.user_id IS '작성 회원 식별자. users.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.content IS '앞뒤 공백을 제거한 일반 텍스트. 유니코드 코드 포인트 기준 1~500자.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.created_at IS '댓글 최초 작성 시각.';
--> statement-breakpoint
COMMENT ON COLUMN post_comments.updated_at IS '댓글 마지막 변경 시각. 등록 시에는 작성 시각과 같다.';
