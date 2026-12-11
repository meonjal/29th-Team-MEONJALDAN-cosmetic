-- 구 버전 API의 쓰기를 중지하고 적용한다. 기존 회원 ID와 소셜 연결을 그대로 이전한다.
BEGIN;
LOCK TABLE users IN ACCESS EXCLUSIVE MODE;
CREATE TABLE social_accounts (
  provider text NOT NULL CHECK (provider IN ('kakao', 'apple')),
  subject text NOT NULL CHECK (length(subject) > 0),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
);
INSERT INTO social_accounts(provider,subject,user_id) SELECT provider,subject,id FROM users;
ALTER TABLE users DROP COLUMN provider, DROP COLUMN subject;
COMMIT;
