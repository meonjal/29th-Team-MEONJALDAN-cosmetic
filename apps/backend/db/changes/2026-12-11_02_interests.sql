-- 기존 DB에 관심사 마스터와 초기 항목을 추가한다. interests 테이블이 없는지 확인한다.
-- 적용 후 sort_order 순으로 10개 항목을 확인한다. 롤백 전 운영 중 변경한 항목을 백업한다.
BEGIN;
CREATE TABLE interests (
  id uuid PRIMARY KEY,
  name varchar(40) NOT NULL CHECK (name = btrim(name) AND length(name) > 0),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT interests_name_unique UNIQUE (name)
);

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
COMMIT;
