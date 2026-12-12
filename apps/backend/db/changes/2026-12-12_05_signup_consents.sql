-- 기존 회원의 과거 동의를 추정하거나 소급 생성하지 않는다.
BEGIN;
CREATE TABLE signup_consents (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  policy_version text NOT NULL CHECK (length(policy_version) > 0),
  terms_accepted boolean NOT NULL CHECK (terms_accepted),
  privacy_accepted boolean NOT NULL CHECK (privacy_accepted),
  marketing_opt_in boolean NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
COMMIT;
