SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "post_bookmarks" (
	"user_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_bookmarks_pk" PRIMARY KEY("user_id","post_id")
);
--> statement-breakpoint
ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_user_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "post_bookmarks" ADD CONSTRAINT "post_bookmarks_post_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
COMMENT ON TABLE post_bookmarks IS '회원 본인만 볼 수 있는 게시글 북마크. 동일 회원과 게시글 조합은 한 건만 저장한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_bookmarks.user_id IS '북마크를 저장한 회원 식별자. users.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_bookmarks.post_id IS '저장한 게시글 식별자. posts.id를 참조한다.';
--> statement-breakpoint
COMMENT ON COLUMN post_bookmarks.created_at IS '최초 북마크 등록 시각. 중복 요청 시 변경되지 않는다.';
