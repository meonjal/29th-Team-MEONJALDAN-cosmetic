import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import type { AdminProductSearch } from '../../application';
import type {
  AdminProductQueryPort,
  AdminProductRow,
} from '../../application/outbound/admin-product-query.port';

// LIKE의 패턴 문자를 이스케이프하고 한글·숫자는 대소문자 변환을 생략한다.
// PostgreSQL이 상품명 통계로 검색 선택도를 추정할 수 있게 한다.
function nameFilter(query: string) {
  if (!query) return sql``;
  const pattern = '%' + query.replace(/[!%_]/g, '!$&') + '%';
  return /^[가-힣0-9 ]+$/u.test(query)
    ? sql`AND p.name LIKE ${pattern} ESCAPE '!'`
    : sql`AND p.name ILIKE ${pattern} ESCAPE '!'`;
}

// 관리자는 비활성 경로도 읽는다. 경로가 깨진 상품도 원본 ID로 찾을 수 있도록 보존한다.
export function adminProductsSql(
  {
    query,
    brandId,
    categoryId,
    productId,
    status,
    limit,
    after,
  }: AdminProductSearch,
  detail = false,
) {
  return sql`WITH RECURSIVE
 paths AS (
 SELECT id,product_type,1 AS depth,
 jsonb_build_array(jsonb_build_object('id',id,'name',name,'isActive',is_active)) AS labels
 FROM product_categories WHERE parent_id IS NULL
 UNION ALL
 SELECT c.id,c.product_type,p.depth+1,
 p.labels||jsonb_build_array(jsonb_build_object('id',c.id,'name',c.name,'isActive',c.is_active))
 FROM product_categories c JOIN paths p ON p.id=c.parent_id AND p.product_type=c.product_type WHERE p.depth<3
 ),
 ${
   categoryId
     ? sql`subtree AS (
 SELECT id,1 AS depth FROM product_categories WHERE id=${categoryId}
 UNION ALL
 SELECT c.id,s.depth+1 FROM product_categories c JOIN subtree s ON c.parent_id=s.id WHERE s.depth<3
 ),`
     : sql``
 }
 page AS MATERIALIZED (
 SELECT p.id,p.version,p.name,p.brand_id,p.category_id,p.status,p.created_at,p.updated_at,
 ${detail ? sql`p.description` : sql`NULL::text`} AS description
 FROM products p WHERE true
 ${productId ? sql`AND p.id=${productId}` : sql``}
 ${brandId ? sql`AND p.brand_id=${brandId}` : sql``}
 ${categoryId ? sql`AND p.category_id IN (SELECT id FROM subtree)` : sql``}
 ${status ? sql`AND p.status=${status}` : sql``}
 ${nameFilter(query)}
 ${after ? sql`AND (p.created_at,p.id)<(${after.at}::timestamptz,${after.id}::uuid)` : sql``}
 ORDER BY p.created_at DESC NULLS LAST,p.id DESC NULLS LAST LIMIT ${detail ? 1 : limit + 1}
 )
 SELECT p.id,p.version,p.name,p.status,p.description,p.brand_id AS "brandId",b.name AS "brandName",
 p.category_id AS "categoryId",c.product_type AS "productType",coalesce(c.labels,'[]') AS "categoryPath",
 to_char(p.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt",
 to_char(p.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAt",
 ${detail ? sql`EXISTS(SELECT FROM product_categories WHERE parent_id=p.category_id)` : sql`false`} AS "hasChildren",
 v.total AS "variantCount",v.active AS "activeVariantCount",v.variants,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'key',i.object_key,'sortOrder',i.sort_order) ORDER BY i.sort_order,i.id)
 FROM (SELECT id,object_key,sort_order FROM product_images WHERE product_id=p.id ORDER BY sort_order,id LIMIT ${detail ? 20 : 1}) i),'[]') AS images
 FROM page p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN paths c ON c.id=p.category_id
 CROSS JOIN LATERAL (
 SELECT count(*)::int AS total,count(*) FILTER (WHERE is_active)::int AS active,
 ${detail ? sql`coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'sortOrder',sort_order,'price',price,'isDefault',is_default,'isActive',is_active) ORDER BY sort_order,id),'[]')` : sql`'[]'::jsonb`} AS variants
 FROM product_variants WHERE product_id=p.id
 ) v ORDER BY p.created_at DESC NULLS LAST,p.id DESC NULLS LAST`;
}
@Injectable()
export class AdminProductQueryAdapter implements AdminProductQueryPort {
  constructor(private readonly db: Database) {}
  async list(input: AdminProductSearch) {
    return (
      await this.db.client.execute<AdminProductRow>(adminProductsSql(input))
    ).rows;
  }
  async detail(productId: string) {
    const result = await this.db.client.execute<AdminProductRow>(
      adminProductsSql({ productId, query: '', limit: 1 }, true),
    );
    return result.rows[0] ?? null;
  }
}
