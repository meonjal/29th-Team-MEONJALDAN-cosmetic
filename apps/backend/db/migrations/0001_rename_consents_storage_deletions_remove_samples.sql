SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
-- 검사 이후 새 샘플이 등록되지 않도록 삭제까지 잠금을 유지한다.
LOCK TABLE samples IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM samples) THEN
    RAISE EXCEPTION 'samples is not empty. Review and archive sample records before migrating.';
  END IF;
END $$;
--> statement-breakpoint
-- 샘플 API를 제거하며 잠금 후 빈 테이블임을 확인했다.
-- squawk-ignore ban-drop-table
DROP TABLE samples;
--> statement-breakpoint
-- 이전 서버의 읽기와 쓰기는 아래 호환 뷰로 유지한다.
-- squawk-ignore renaming-table
ALTER TABLE retired_profile_photos RENAME TO storage_object_deletions;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE storage_object_deletions RENAME CONSTRAINT retired_profile_photos_pkey TO storage_object_deletions_pkey;
--> statement-breakpoint
-- squawk-ignore renaming-table
ALTER TABLE signup_consents RENAME TO user_consents;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE user_consents RENAME CONSTRAINT signup_consents_pkey TO user_consents_pkey;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE user_consents RENAME CONSTRAINT signup_consents_user_id_fkey TO user_consents_user_id_fkey;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE user_consents RENAME CONSTRAINT signup_consents_policy_version_check TO user_consents_policy_version_check;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE user_consents RENAME CONSTRAINT signup_consents_terms_accepted_check TO user_consents_terms_accepted_check;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER TABLE user_consents RENAME CONSTRAINT signup_consents_privacy_accepted_check TO user_consents_privacy_accepted_check;
--> statement-breakpoint
-- squawk-ignore renaming-object
ALTER INDEX retired_profile_photos_due RENAME TO storage_object_deletions_due;
--> statement-breakpoint
-- 배포 중인 이전 서버와 롤백을 지원한다. 이전 버전 지원 종료 후 제거한다.
CREATE VIEW signup_consents WITH (security_invoker = true) AS
  SELECT user_id, policy_version, terms_accepted, privacy_accepted, marketing_opt_in, accepted_at
  FROM user_consents;
--> statement-breakpoint
CREATE VIEW retired_profile_photos WITH (security_invoker = true) AS
  SELECT object_key, user_id, retired_at, next_attempt_at
  FROM storage_object_deletions;
