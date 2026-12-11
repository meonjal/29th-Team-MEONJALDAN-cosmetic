-- 기존 samples 전용 DB에 소셜 계정과 재사용 방지용 nonce를 추가한다.
-- 적용 전 users와 social_login_nonces가 없는지 확인한다. 기존 행 변경은 없다.
-- 적용 후 두 테이블과 (provider, subject) 고유 제약을 확인한다.
-- 복구 시 신규 가입 데이터를 먼저 백업하고 두 테이블을 제거한다.
BEGIN;
CREATE TABLE users (
  id uuid PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('kakao', 'apple')),
  subject text NOT NULL CHECK (length(subject) > 0),
  name text,
  phone_number text,
  email text,
  profile_image_url text,
  UNIQUE (provider, subject)
);

CREATE TABLE social_login_nonces (
  hash char(64) PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE INDEX social_login_nonces_expiry ON social_login_nonces (expires_at);
COMMIT;
