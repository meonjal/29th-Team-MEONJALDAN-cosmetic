SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
-- 빈 PostgreSQL 데이터베이스에 한 번 적용한다.
CREATE TABLE samples (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) <= 100) CHECK (length(trim(name)) > 0)
);
--> statement-breakpoint

CREATE TABLE users (
  id uuid PRIMARY KEY,
  name text,
  phone_number text,
  email text,
  profile_image_url text,
  nickname text
  CHECK (nickname ~ '^[가-힣A-Za-z0-9]{2,12}$'),
  additional_profile_image_urls text[] NOT NULL DEFAULT '{}',
  CONSTRAINT users_profile_images_check CHECK (
    cardinality(additional_profile_image_urls) = 0 OR (
      profile_image_url IS NOT NULL AND array_ndims(additional_profile_image_urls) = 1
      AND array_lower(additional_profile_image_urls, 1) = 1
      AND cardinality(additional_profile_image_urls) <= 4
      AND array_position(additional_profile_image_urls, NULL) IS NULL
    )
  ),
  profile_image_object_keys text[] NOT NULL DEFAULT '{}',
  CONSTRAINT users_profile_photo_count CHECK (
    cardinality(profile_image_object_keys) + cardinality(additional_profile_image_urls)
    + (profile_image_url IS NOT NULL)::integer <= 5
    AND array_position(profile_image_object_keys, NULL) IS NULL
  )
);
--> statement-breakpoint

CREATE TABLE social_accounts (
  provider text NOT NULL CHECK (provider IN ('kakao', 'apple')),
  subject text NOT NULL CHECK (length(subject) > 0),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
);
--> statement-breakpoint

CREATE TABLE social_login_nonces (
  hash text CHECK (length(hash) = 64) PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX social_login_nonces_expiry ON social_login_nonces (expires_at);
--> statement-breakpoint

CREATE TABLE interests (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) <= 40) CHECK (name = btrim(name) AND length(name) > 0),
  -- 표시 순서의 API 범위는 0부터 2147483647까지다.
  -- squawk-ignore prefer-bigint-over-int
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT interests_name_unique UNIQUE (name)
);
--> statement-breakpoint

INSERT INTO interests (id, name, sort_order) VALUES
  ('8344d1e2-4716-4ee1-a371-000000000001', '립', 10),
  ('8344d1e2-4716-4ee1-a371-000000000002', '아이', 20),
  ('8344d1e2-4716-4ee1-a371-000000000003', '베이스', 30),
  ('8344d1e2-4716-4ee1-a371-000000000004', '치크', 40),
  ('8344d1e2-4716-4ee1-a371-000000000005', '네일', 50),
  ('8344d1e2-4716-4ee1-a371-000000000006', '디바이스', 60),
  ('8344d1e2-4716-4ee1-a371-000000000007', '글로우', 70),
  ('8344d1e2-4716-4ee1-a371-000000000008', '데일리', 80),
  ('8344d1e2-4716-4ee1-a371-000000000009', '웜톤', 90),
  ('8344d1e2-4716-4ee1-a371-000000000010', '쿨톤', 100);
--> statement-breakpoint

CREATE TABLE user_interests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL,
  PRIMARY KEY (user_id, interest_id),
  CONSTRAINT user_interests_interest_fk FOREIGN KEY (interest_id)
    REFERENCES interests(id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE INDEX user_interests_interest_id ON user_interests (interest_id);
--> statement-breakpoint

CREATE TABLE brands (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) <= 40) CHECK (name = btrim(name) AND length(name) > 0),
  -- 표시 순서의 API 범위는 0부터 2147483647까지다.
  -- squawk-ignore prefer-bigint-over-int
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT brands_name_unique UNIQUE (name)
);
--> statement-breakpoint

INSERT INTO brands (id, name, sort_order) VALUES
  ('4d40a9fa-8833-4f30-ba31-000000000001', '피치룸', 10),
  ('4d40a9fa-8833-4f30-ba31-000000000002', '루미에뜨', 20),
  ('4d40a9fa-8833-4f30-ba31-000000000003', '온결', 30),
  ('4d40a9fa-8833-4f30-ba31-000000000004', '벨로아', 40),
  ('4d40a9fa-8833-4f30-ba31-000000000005', '담홍', 50),
  ('4d40a9fa-8833-4f30-ba31-000000000006', '오브제로', 60),
  ('4d40a9fa-8833-4f30-ba31-000000000007', '무화과상점', 70),
  ('4d40a9fa-8833-4f30-ba31-000000000008', '글래시아', 80),
  ('4d40a9fa-8833-4f30-ba31-000000000009', '설탕공방', 90),
  ('4d40a9fa-8833-4f30-ba31-000000000010', '누드앤코', 100),
  ('4d40a9fa-8833-4f30-ba31-000000000011', '스튜디오민', 110),
  ('4d40a9fa-8833-4f30-ba31-000000000012', '달리아', 120),
  ('4d40a9fa-8833-4f30-ba31-000000000013', '빛결', 130),
  ('4d40a9fa-8833-4f30-ba31-000000000014', '톡톡랩', 140),
  ('4d40a9fa-8833-4f30-ba31-000000000015', '바람결', 150),
  ('4d40a9fa-8833-4f30-ba31-000000000016', '손끝온', 160);
--> statement-breakpoint

CREATE TABLE user_preferred_brands (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL,
  PRIMARY KEY (user_id, brand_id),
  CONSTRAINT user_preferred_brands_brand_fk FOREIGN KEY (brand_id)
    REFERENCES brands(id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE INDEX user_preferred_brands_brand_id ON user_preferred_brands (brand_id);
--> statement-breakpoint

CREATE TABLE retired_profile_photos (
  object_key text PRIMARY KEY,
  user_id uuid NOT NULL,
  retired_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX retired_profile_photos_due ON retired_profile_photos (next_attempt_at)
  WHERE next_attempt_at IS NOT NULL;
--> statement-breakpoint

CREATE TABLE signup_consents (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  policy_version text NOT NULL CHECK (length(policy_version) > 0),
  terms_accepted boolean NOT NULL CHECK (terms_accepted),
  privacy_accepted boolean NOT NULL CHECK (privacy_accepted),
  marketing_opt_in boolean NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
--> statement-breakpoint

CREATE TABLE user_sessions (
  token_hash text CHECK (length(token_hash) = 64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX user_sessions_expiry ON user_sessions (expires_at);
