SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "post_topics" (
	"post_id" uuid NOT NULL,
	"interest_id" uuid NOT NULL,
	CONSTRAINT "post_topics_pkey" PRIMARY KEY("post_id","interest_id")
);
--> statement-breakpoint
ALTER TABLE "post_topics" ADD CONSTRAINT "post_topics_post_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "post_topics" ADD CONSTRAINT "post_topics_interest_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."interests"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "post_topics_interest_idx" ON "post_topics" USING btree ("interest_id");
--> statement-breakpoint
COMMENT ON TABLE public.post_topics IS '게시글 발행 시 선택한 주제. 기존 게시글에는 임의의 주제를 배정하지 않는다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_topics.post_id IS '게시글 식별자. 게시글 삭제 시 주제 연결도 삭제한다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_topics.interest_id IS '관심사 마스터 식별자. 게시글에서 사용하는 동안 삭제할 수 없다.';
