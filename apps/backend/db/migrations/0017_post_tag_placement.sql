-- 기존 행의 신규 컬럼은 모두 NULL이므로 기존 데이터를 다시 스캔하지 않는다.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
SET LOCAL statement_timeout = '30s';
--> statement-breakpoint
ALTER TABLE post_product_tags
 ADD COLUMN post_media_id uuid,
 ADD COLUMN x numeric(7,6),
 ADD COLUMN y numeric(7,6),
 ADD CONSTRAINT post_tags_placement_check CHECK (
   (post_media_id IS NULL AND x IS NULL AND y IS NULL)
   OR (post_media_id IS NOT NULL AND x IS NOT NULL AND y IS NOT NULL
       AND x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1)
 ) NOT VALID;
--> statement-breakpoint
COMMENT ON COLUMN post_product_tags.post_media_id IS '상품을 표시할 동일 게시글의 사진 ID. 위치 미지정 시 두 좌표와 함께 NULL.';
--> statement-breakpoint
COMMENT ON COLUMN post_product_tags.x IS '사진 왼쪽에서 오른쪽으로 증가하는 가로 비율(0~1).';
--> statement-breakpoint
COMMENT ON COLUMN post_product_tags.y IS '사진 위에서 아래로 증가하는 세로 비율(0~1).';
--> statement-breakpoint
-- 상품 위치가 참조하는 첨부는 발행 후 오프라인 도구에서만 변경한다.
DO $permissions$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='cosmetic_svc') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON post_media FROM cosmetic_svc;
    IF has_any_column_privilege('cosmetic_svc','post_media','UPDATE')
       OR has_table_privilege('cosmetic_svc','post_media','DELETE,TRUNCATE') THEN
      RAISE EXCEPTION 'Unsafe inherited privileges on post_media';
    END IF;
  END IF;
END
$permissions$;
