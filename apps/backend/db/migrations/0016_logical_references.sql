SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
SET LOCAL search_path = public, pg_temp;
--> statement-breakpoint
-- ADR 0004: both application images must already validate references before this release.
-- Only the named FK drops below are intentional.
-- Fingerprint of the 36 validated definitions at 0015, ordered by constraint name.
DO $preflight$
BEGIN
  IF (SELECT md5(string_agg(conrelid::regclass::text || ':' || conname || ':' || pg_get_constraintdef(oid), E'\n' ORDER BY conname COLLATE "C"))
      FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace)
      IS DISTINCT FROM '070d91990b0255ad97a715a0c60ac251' THEN
    RAISE EXCEPTION 'Expected the 36 original references from 0015';
  END IF;
  IF EXISTS (SELECT FROM users u WHERE NOT EXISTS (SELECT FROM notification_settings s WHERE s.user_id=u.id)) THEN
    RAISE EXCEPTION 'Missing notification settings';
  END IF;
END
$preflight$;
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "admin_login_histories" DROP CONSTRAINT "admin_login_histories_admin_id_admins_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "admin_login_histories" DROP CONSTRAINT "admin_login_histories_actor_id_admins_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "admin_sessions" DROP CONSTRAINT "admin_sessions_admin_id_admins_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "in_app_notifications" DROP CONSTRAINT "in_app_notifications_recipient_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "in_app_notifications" DROP CONSTRAINT "in_app_notifications_actor_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "in_app_notifications" DROP CONSTRAINT "in_app_notifications_post_id_posts_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "in_app_notifications" DROP CONSTRAINT "in_app_notifications_comment_id_post_comments_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "media_uploads" DROP CONSTRAINT "media_uploads_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "notification_settings" DROP CONSTRAINT "notification_settings_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_bookmarks" DROP CONSTRAINT "post_bookmarks_user_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_bookmarks" DROP CONSTRAINT "post_bookmarks_post_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_comments" DROP CONSTRAINT "post_comments_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_comments" DROP CONSTRAINT "post_comments_post_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_likes" DROP CONSTRAINT "post_likes_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_likes" DROP CONSTRAINT "post_likes_post_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_media" DROP CONSTRAINT "post_media_post_id_posts_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_media" DROP CONSTRAINT "post_media_media_upload_id_media_uploads_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_product_tags" DROP CONSTRAINT "post_product_tags_post_id_posts_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_product_tags" DROP CONSTRAINT "post_product_tags_product_variant_id_product_variants_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_topics" DROP CONSTRAINT "post_topics_post_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "post_topics" DROP CONSTRAINT "post_topics_interest_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "posts" DROP CONSTRAINT "posts_user_id_users_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "product_categories" DROP CONSTRAINT "product_categories_parent_type_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "product_images" DROP CONSTRAINT "product_images_product_id_products_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "product_variants" DROP CONSTRAINT "product_variants_product_id_products_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "products" DROP CONSTRAINT "products_category_id_product_categories_id_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "products" DROP CONSTRAINT "products_brand_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_sessions" DROP CONSTRAINT "user_sessions_user_id_fkey";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "social_accounts" DROP CONSTRAINT "social_accounts_user_id_fkey";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_consents" DROP CONSTRAINT "user_consents_user_id_fkey";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_follows" DROP CONSTRAINT "user_follows_follower_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_follows" DROP CONSTRAINT "user_follows_followee_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_interests" DROP CONSTRAINT "user_interests_user_id_fkey";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_interests" DROP CONSTRAINT "user_interests_interest_fk";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_preferred_brands" DROP CONSTRAINT "user_preferred_brands_user_id_fkey";
--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_preferred_brands" DROP CONSTRAINT "user_preferred_brands_brand_fk";

--> statement-breakpoint
-- Bootstrap creates this role in service deployments. Bare developer DBs may omit it.
DO $permissions$
DECLARE
  parent_table text;
  editable text;
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='cosmetic_svc') THEN
    REVOKE DELETE, TRUNCATE ON users, posts, post_comments, admins, media_uploads,
      product_categories, product_variants, products FROM cosmetic_svc;
    FOREACH parent_table IN ARRAY ARRAY['users','posts','post_comments','admins',
      'media_uploads','product_categories','product_variants','products','brands','interests']
    LOOP
      SELECT string_agg(quote_ident(column_name), ',') INTO editable
        FROM information_schema.columns WHERE table_schema='public' AND table_name=parent_table
          AND column_name NOT IN ('id','product_type','parent_id','brand_id','category_id','product_id','user_id','post_id');
      EXECUTE format('REVOKE UPDATE ON %I FROM cosmetic_svc',parent_table);
      EXECUTE format('GRANT UPDATE (%s) ON %I TO cosmetic_svc',editable,parent_table);
      IF has_column_privilege('cosmetic_svc',parent_table,'id','UPDATE')
        OR has_table_privilege('cosmetic_svc',parent_table,'TRUNCATE')
        OR (parent_table NOT IN ('brands','interests') AND has_table_privilege('cosmetic_svc',parent_table,'DELETE')) THEN
        RAISE EXCEPTION 'Unsafe inherited privileges on %',parent_table;
      END IF;
    END LOOP;
  END IF;
END
$permissions$;
