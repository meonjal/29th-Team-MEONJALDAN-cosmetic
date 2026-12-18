import { sql } from 'drizzle-orm';

// 루트에서 도달 가능한 활성 경로만 구성한다. 숨겨진 자식도 말단 여부에 반영한다.
export const catalogCategories = sql`WITH RECURSIVE paths AS (
 SELECT c.id,c.parent_id,c.name,c.product_type,c.sort_order,ARRAY[c.id] AS ids,
 jsonb_build_array(jsonb_build_object('id',c.id,'name',c.name)) AS labels
 FROM product_categories c WHERE c.parent_id IS NULL AND c.is_active
 UNION ALL
 SELECT c.id,c.parent_id,c.name,c.product_type,c.sort_order,p.ids||c.id,
 p.labels||jsonb_build_array(jsonb_build_object('id',c.id,'name',c.name))
 FROM paths p JOIN product_categories c ON c.parent_id=p.id AND c.product_type=p.product_type
 WHERE c.is_active AND cardinality(p.ids)<3
), catalog_categories AS MATERIALIZED (
 SELECT paths.*,NOT EXISTS(SELECT FROM product_categories child WHERE child.parent_id=paths.id) AS leaf FROM paths
)`;
