SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
CREATE TABLE "in_app_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"post_id" uuid,
	"comment_id" uuid,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp (3) with time zone,
	CONSTRAINT "in_app_notifications_other_user" CHECK ("in_app_notifications"."actor_user_id" <> "in_app_notifications"."recipient_user_id"),
	CONSTRAINT "in_app_notifications_target" CHECK (
    ("in_app_notifications"."type"='NEW_FOLLOWER' AND "in_app_notifications"."post_id" IS NULL AND "in_app_notifications"."comment_id" IS NULL)
    OR ("in_app_notifications"."type" IN ('POST_LIKED','FOLLOWED_USER_POST_PUBLISHED') AND "in_app_notifications"."post_id" IS NOT NULL AND "in_app_notifications"."comment_id" IS NULL)
    OR ("in_app_notifications"."type"='POST_COMMENTED' AND "in_app_notifications"."post_id" IS NOT NULL AND "in_app_notifications"."comment_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"in_app_enabled" boolean DEFAULT true NOT NULL,
	"post_like_enabled" boolean DEFAULT true NOT NULL,
	"post_comment_enabled" boolean DEFAULT true NOT NULL,
	"new_follower_enabled" boolean DEFAULT true NOT NULL,
	"followed_user_post_enabled" boolean DEFAULT true NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_settings_version" CHECK ("notification_settings"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_comment_id_post_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."post_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "in_app_notifications_like" ON "in_app_notifications" USING btree ("recipient_user_id","actor_user_id","post_id") WHERE "in_app_notifications"."type"='POST_LIKED';--> statement-breakpoint
CREATE UNIQUE INDEX "in_app_notifications_follow" ON "in_app_notifications" USING btree ("recipient_user_id","actor_user_id") WHERE "in_app_notifications"."type"='NEW_FOLLOWER';--> statement-breakpoint
CREATE UNIQUE INDEX "in_app_notifications_comment" ON "in_app_notifications" USING btree ("recipient_user_id","comment_id") WHERE "in_app_notifications"."type"='POST_COMMENTED';--> statement-breakpoint
CREATE UNIQUE INDEX "in_app_notifications_post" ON "in_app_notifications" USING btree ("recipient_user_id","post_id") WHERE "in_app_notifications"."type"='FOLLOWED_USER_POST_PUBLISHED';--> statement-breakpoint
CREATE INDEX "in_app_notifications_inbox" ON "in_app_notifications" USING btree ("recipient_user_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "in_app_notifications_expiry" ON "in_app_notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "in_app_notifications_post_id" ON "in_app_notifications" USING btree ("post_id");
--> statement-breakpoint
COMMENT ON TABLE notification_settings IS '회원별 인앱 알림 수신 설정. 최초 가입 때 생성하고 회원 삭제 시 제거한다.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.user_id IS '회원 식별자. users.id를 참조하며 회원당 한 행이다.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.in_app_enabled IS '전체 인앱 알림 생성 허용 여부. 끄더라도 개별 선택을 유지한다.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.post_like_enabled IS '내 글 좋아요 알림 허용 여부.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.post_comment_enabled IS '내 글 댓글 알림 허용 여부.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.new_follower_enabled IS '새 팔로워 알림 허용 여부.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.followed_user_post_enabled IS '팔로우한 회원의 새 글 알림 허용 여부.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.version IS '동시 변경 감지용 설정 버전. 1부터 시작해 변경마다 1 증가한다.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.created_at IS '수신 설정 초기화 시각.';
--> statement-breakpoint
COMMENT ON COLUMN notification_settings.updated_at IS '마지막 설정 변경 시각.';
--> statement-breakpoint
COMMENT ON TABLE in_app_notifications IS '수신자별 활동 알림. 원본 삭제와 관계 취소 시 관련 항목을 제거하고 30일간 노출한다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.id IS '인앱 알림 식별자.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.recipient_user_id IS '알림을 받는 회원의 users.id. 회원 삭제 시 제거한다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.actor_user_id IS '활동을 수행한 회원의 users.id. 수신자와 다르며 회원 삭제 시 제거한다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.type IS 'POST_LIKED 좋아요, POST_COMMENTED 댓글, NEW_FOLLOWER 새 팔로워, FOLLOWED_USER_POST_PUBLISHED 팔로우한 회원의 새 글.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.post_id IS '원본 posts.id. 새 팔로워 알림은 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.comment_id IS '원본 post_comments.id. 댓글 알림 외에는 NULL이다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.created_at IS '알림 생성 시각. 이 시점부터 720시간 노출한다.';
--> statement-breakpoint
COMMENT ON COLUMN in_app_notifications.read_at IS '최초 읽음 시각. NULL이면 미읽음이다.';
--> statement-breakpoint
INSERT INTO notification_settings (user_id) SELECT id FROM users ON CONFLICT (user_id) DO NOTHING;
