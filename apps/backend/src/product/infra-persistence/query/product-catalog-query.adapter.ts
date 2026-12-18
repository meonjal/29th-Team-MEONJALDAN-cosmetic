import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { catalogCategories } from '../../../app/catalog-categories';
import { Database } from '../../../app/persistence.module';
import type {
  ProductSearch,
  VariantSearch,
  CatalogVariant,
  CatalogFailure,
} from '../../application';
import type {
  ProductCatalogQueryPort,
  ProductRow,
} from '../../application/outbound/product-catalog-query.port';

const selectable = sql`p.status='ACTIVE' AND EXISTS(
 SELECT FROM product_variants v WHERE v.product_id=p.id AND v.is_active
)`;
const variant = sql`jsonb_build_object('id',v.id,'name',CASE WHEN NOT v.is_default THEN v.name END,
 'isDefault',v.is_default,'price',v.price)`;

// 한글·숫자로만 구성된 검색어는 후보마다 이름 대소문자를 변환할 필요가 없다.
function nameFilter(query: string) {
  if (!query) return sql``;
  const productMatch = /^[가-힣0-9 ]+$/u.test(query)
    ? sql`strpos(p.name,${query}::text)>0`
    : sql`strpos(lower(p.name),lower(${query}::text))>0`;
  return sql`AND (${productMatch} OR p.brand_id IN
 (SELECT id FROM brands WHERE strpos(lower(name),lower(${query}::text))>0))`;
}

export function catalogProductsSql(
  { query, categoryId, productType, brandId, after, limit }: ProductSearch,
  id?: string,
) {
  // 상품 단위로 먼저 페이지를 자르고 사진과 옵션을 각각 집계한다.
  return sql`${catalogCategories},
    filter_check AS (
      SELECT CASE
      ${brandId ? sql`WHEN NOT EXISTS(SELECT FROM brands WHERE id=${brandId}) THEN 'CATALOG_BRAND_NOT_FOUND'` : sql``}
      ${categoryId ? sql`WHEN NOT EXISTS(SELECT FROM catalog_categories WHERE id=${categoryId}) THEN 'CATALOG_CATEGORY_NOT_FOUND'` : sql``}
      ${categoryId && productType ? sql`WHEN EXISTS(SELECT FROM catalog_categories WHERE id=${categoryId} AND product_type<>${productType}) THEN 'CATALOG_FILTER_MISMATCH'` : sql``}
      WHEN true THEN NULL::text END AS error
    ), page AS MATERIALIZED (
      SELECT p.id,p.name,p.created_at,p.brand_id,p.category_id
      FROM products p
      WHERE ${selectable}
      AND p.category_id IN (SELECT id FROM catalog_categories WHERE leaf
      ${categoryId ? sql`AND ${categoryId}::uuid=ANY(ids)` : sql``}
      ${productType ? sql`AND product_type=${productType}` : sql``})
      AND EXISTS(SELECT FROM brands b WHERE b.id=p.brand_id)
      ${id ? sql`AND p.id=${id}` : sql``}
      ${brandId ? sql`AND p.brand_id=${brandId}` : sql``}
      ${nameFilter(query)}
      ${after ? sql`AND (p.created_at,p.id)<(${after.at}::timestamptz,${after.id}::uuid)` : sql``}
      ORDER BY p.created_at DESC NULLS LAST,p.id DESC NULLS LAST LIMIT ${limit + 1}
    ), results AS (
      SELECT p.id,p.name,to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
      ${id ? sql`(SELECT description FROM products WHERE id=p.id)` : sql`NULL`} AS description,
      c.product_type AS "productType",c.labels AS "categoryPath",
      jsonb_build_object('id',c.id,'name',c.name) AS category,
      jsonb_build_object('id',b.id,'name',b.name) AS brand,
      options.total AS "variantCount",options.sole AS "soleVariant",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'key',i.object_key) ORDER BY i.sort_order)
        FROM (SELECT id,object_key,sort_order FROM product_images WHERE product_id=p.id
        ORDER BY sort_order LIMIT ${id ? 20 : 1}) i),'[]') AS images
      FROM page p JOIN brands b ON b.id=p.brand_id JOIN catalog_categories c ON c.id=p.category_id
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS total,
          CASE WHEN count(*)=1 THEN (SELECT ${variant} FROM product_variants v WHERE v.product_id=p.id AND v.is_active LIMIT 1) END AS sole
        FROM product_variants WHERE product_id=p.id AND is_active
      ) options
    )
    SELECT f.error,COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.at DESC,r.id DESC)
    FILTER(WHERE r.id IS NOT NULL),'[]') AS items
    FROM filter_check f LEFT JOIN results r ON f.error IS NULL GROUP BY f.error`;
}
export function catalogVariantsSql({ productId, after, limit }: VariantSearch) {
  return sql`${catalogCategories}
 SELECT COALESCE((SELECT jsonb_agg(${variant}||jsonb_build_object('sortOrder',v.sort_order) ORDER BY v.sort_order,v.id)
 FROM (SELECT * FROM product_variants WHERE product_id=p.id AND is_active
 ${after ? sql`AND (sort_order,id)>(${after.sortOrder}::int,${after.id}::uuid)` : sql``}
 ORDER BY sort_order,id LIMIT ${limit + 1}) v),'[]') AS items
 FROM products p JOIN brands b ON b.id=p.brand_id
 JOIN catalog_categories c ON c.id=p.category_id AND c.leaf
 WHERE p.id=${productId} AND ${selectable}`;
}
@Injectable()
export class ProductCatalogQueryAdapter implements ProductCatalogQueryPort {
  constructor(private readonly db: Database) {}
  async products(input: ProductSearch, id?: string) {
    return (
      await this.db.client.execute<{
        error: CatalogFailure | null;
        items: ProductRow[];
      }>(catalogProductsSql(input, id))
    ).rows[0];
  }
  async variants(input: VariantSearch) {
    const result = await this.db.client.execute<{
      items: (CatalogVariant & { sortOrder: number })[];
    }>(catalogVariantsSql(input));
    return result.rows[0]?.items ?? null;
  }
}
