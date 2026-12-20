import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { productCategories } from './schema';

// 숨겨진 경로도 포함한다. 순환·4단계 경로는 루트에 도달하지 못하므로 연결을 거절한다.
async function readPath(db: NodePgDatabase, id: string) {
  return (
    await db.execute<{
      id: string;
      parentId: string | null;
      productType: 'COSMETIC' | 'DEVICE';
      isActive: boolean;
    }>(sql`
 WITH RECURSIVE path AS (
   SELECT id,parent_id,product_type,is_active,1 AS depth FROM product_categories WHERE id=${id}
   UNION ALL
   SELECT c.id,c.parent_id,c.product_type,c.is_active,p.depth+1
   FROM product_categories c JOIN path p ON c.id=p.parent_id WHERE p.depth<3
 )
 SELECT id,parent_id AS "parentId",product_type AS "productType",is_active AS "isActive"
 FROM path ORDER BY depth`)
  ).rows;
}

// 게시글 발행과 같은 UUID 순서로 잠근다. 분류 변경과 자식 추가는 대상 행을 처음부터 배타 잠금한다.
export async function lockCategoryPath(
  db: NodePgDatabase,
  id: string,
  mode: 'share' | 'update',
) {
  const before = await readPath(db, id);
  if (!before.length) return null;
  const ids = [...new Set(before.map((c) => c.id))].sort();
  for (const key of ids) {
    await db
      .select({ id: productCategories.id })
      .from(productCategories)
      .where(eq(productCategories.id, key))
      .for(key === before[0].id ? mode : 'share');
  }
  const rows = await readPath(db, id);
  const target = rows[0];
  if (!target) return null;
  const valid =
    rows.length === before.length &&
    rows.at(-1)?.parentId === null &&
    rows.every(
      (c, i) => c.id === before[i].id && c.productType === target.productType,
    );
  return {
    depth: rows.length,
    productType: target.productType,
    valid,
    isEffectivelyActive: valid && rows.every((c) => c.isActive),
  };
}
