-- users, interests 테이블에 마이페이지 프로필과 관심사 선택을 추가한다.
-- 기존 계정은 별명 NULL, 선택 0개로 유지한다. 최초 프로필 저장부터 1개 이상 필요하다.
-- 적용 후 user_interests의 기본 키와 외래 키를 확인한다. 롤백 전 선택 데이터와 별명을 백업한다.
BEGIN;
ALTER TABLE users ADD COLUMN nickname varchar(12)
  CHECK (nickname ~ '^[가-힣A-Za-z0-9]{2,12}$');

CREATE TABLE user_interests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL,
  PRIMARY KEY (user_id, interest_id),
  CONSTRAINT user_interests_interest_fk FOREIGN KEY (interest_id)
    REFERENCES interests(id) ON DELETE RESTRICT
);
CREATE INDEX user_interests_interest_id ON user_interests (interest_id);
COMMIT;
