SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
-- 같은 ALTER 문에서 각 제약을 더 엄격한 검사로 교체한다.
-- NOT VALID로 기존 행을 보존하고 새로 쓰거나 변경하는 행에만 적용한다.
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_comments" DROP CONSTRAINT "post_comments_content_check",
  ADD CONSTRAINT "post_comments_content_check" CHECK (char_length("post_comments"."content") between 1 and 200 and "post_comments"."content" ~ '[^[:space:]]') NOT VALID;
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_media" DROP CONSTRAINT "post_media_order_check",
  ADD CONSTRAINT "post_media_order_check" CHECK ("post_media"."sort_order" between 0 and 4) NOT VALID;
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "posts" DROP CONSTRAINT "posts_content_check",
  ADD CONSTRAINT "posts_content_check" CHECK (length(btrim("posts"."content")) between 1 and 500) NOT VALID;
--> statement-breakpoint
COMMENT ON COLUMN public.posts.content IS '앞뒤 공백을 제거한 게시글 본문. 최대 500자이며 생략하거나 공백만 입력하면 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_comments.content IS '앞뒤 공백을 제거한 일반 텍스트. 유니코드 코드 포인트 기준 1~200자.';
--> statement-breakpoint
COMMENT ON TABLE public.post_media IS '게시글에 첨부한 사진과 영상을 표시 순서대로 연결한다. 게시글당 총 1~5개이며 영상은 최대 1개다.';
--> statement-breakpoint
COMMENT ON COLUMN public.post_media.sort_order IS '게시글 내 표시 순서(0~4). 0이 대표 미디어이며 같은 게시글에서 순서가 중복되지 않는다.';
