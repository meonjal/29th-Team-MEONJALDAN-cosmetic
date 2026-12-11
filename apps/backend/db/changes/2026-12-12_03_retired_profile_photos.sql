-- 기존 사진에는 영향을 주지 않는다. 새로 해제한 키만 기록한다.
BEGIN;
CREATE TABLE retired_profile_photos (
  object_key text PRIMARY KEY,
  user_id uuid NOT NULL,
  retired_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz DEFAULT now()
);
CREATE INDEX retired_profile_photos_due ON retired_profile_photos (next_attempt_at)
  WHERE next_attempt_at IS NOT NULL;
COMMIT;
