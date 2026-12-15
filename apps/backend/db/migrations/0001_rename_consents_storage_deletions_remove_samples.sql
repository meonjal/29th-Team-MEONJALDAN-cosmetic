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
-- 구버전 API를 중지한 상태에서 테이블, 제약조건, 인덱스 이름만 변경한다.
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
