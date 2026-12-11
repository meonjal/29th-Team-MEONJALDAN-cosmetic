-- 프로필 변경 SQL 적용 후 실행한다. 기존 사용자의 선호 브랜드는 빈 목록이다.
-- 적용 후 초기 브랜드 16개와 외래 키를 확인한다. 복구 전 마스터와 사용자 선택을 백업한다.
BEGIN;
CREATE TABLE brands (
  id uuid PRIMARY KEY,
  name varchar(40) NOT NULL CHECK (name = btrim(name) AND length(name) > 0),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT brands_name_unique UNIQUE (name)
);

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

CREATE TABLE user_preferred_brands (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL,
  PRIMARY KEY (user_id, brand_id),
  CONSTRAINT user_preferred_brands_brand_fk FOREIGN KEY (brand_id)
    REFERENCES brands(id) ON DELETE RESTRICT
);
CREATE INDEX user_preferred_brands_brand_id ON user_preferred_brands (brand_id);
COMMIT;
