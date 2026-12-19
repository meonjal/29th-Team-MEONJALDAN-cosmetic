import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  constraintName,
  lockReferences,
} from '../../../app/persistence.module';
import {
  products,
  productVariants,
  productImages,
  brands,
  productCategories,
} from '../../../app/schema';
import { catalogCategories } from '../../../app/catalog-categories';
import type { ProductEdit } from '../../application/outbound/product-command.port';
import {
  ProductEditConflict,
  ProductBrandMissing,
  ProductCategoryMissing,
  ProductCategoryUnavailable,
  ProductNameConflict,
  ProductMissing,
} from '../../application';

async function path(db: NodePgDatabase, id: string) {
  const result = await db.execute<{
    ids: string[] | null;
    productType: string;
    leaf: boolean;
  }>(sql`${catalogCategories}
 SELECT c.product_type AS "productType",p.ids,p.leaf
 FROM product_categories c LEFT JOIN catalog_categories p ON p.id=c.id WHERE c.id=${id}`);
  if (!result.rows[0]) throw new ProductCategoryMissing();
  return result.rows[0];
}

async function lockReferencesForEdit(
  db: NodePgDatabase,
  { before, next }: ProductEdit,
) {
  if (!(await lockReferences(db, brands, [before.brandId])))
    throw new ProductBrandMissing();
  const target = await path(db, next.categoryId);
  const ids = before.categoryPath.map((c) => c.id);
  if (
    !(await lockReferences(db, productCategories, [
      ...ids,
      ...(target.ids ?? [next.categoryId]),
    ]))
  )
    throw new ProductCategoryUnavailable();
  const checked = await path(db, next.categoryId);
  if (!isDeepStrictEqual(checked, target))
    throw new ProductCategoryUnavailable();
  if (next.categoryId !== before.categoryId) {
    const source = await path(db, before.categoryId);
    if (
      !before.productType ||
      source.productType !== before.productType ||
      checked.productType !== before.productType
    )
      throw new ProductCategoryUnavailable();
  }
  if (
    (next.status === 'ACTIVE' || next.categoryId !== before.categoryId) &&
    (!checked.ids || !checked.leaf)
  )
    throw new ProductCategoryUnavailable();
}

// 상품을 먼저 잠근 뒤 변경 전 읽은 옵션과 이미지의 소속을 확인한다.
async function lockChildren(db: NodePgDatabase, { before }: ProductEdit) {
  const options = await db
    .select({
      id: productVariants.id,
      name: productVariants.name,
      price: productVariants.price,
      isActive: productVariants.isActive,
      isDefault: productVariants.isDefault,
      sortOrder: productVariants.sortOrder,
    })
    .from(productVariants)
    .where(eq(productVariants.productId, before.id))
    .orderBy(productVariants.id)
    .for('update');
  const photos = await db
    .select({
      id: productImages.id,
      key: productImages.objectKey,
      sortOrder: productImages.sortOrder,
    })
    .from(productImages)
    .where(eq(productImages.productId, before.id))
    .orderBy(productImages.id)
    .for('update');
  const byId = (a: { id: string }, b: { id: string }) =>
    a.id.localeCompare(b.id);
  if (
    !isDeepStrictEqual(options, [...before.variants].sort(byId)) ||
    !isDeepStrictEqual(photos, [...before.images].sort(byId))
  )
    throw new ProductEditConflict('PRODUCT_VERSION_CONFLICT');
}

async function saveVariants(db: NodePgDatabase, { before, next }: ProductEdit) {
  const old = new Map(before.variants.map((v) => [v.id, v]));
  const changed = next.variants.filter(
    (v) => old.has(v.id) && !isDeepStrictEqual(v, old.get(v.id)),
  );
  const added = next.variants.filter((v) => !old.has(v.id));
  const names = new Set(
    [...before.variants, ...next.variants].map((v) => v.name),
  );
  // 이름 맞교환 도중에도 기존 유일 제약을 유지한다.
  const renames = changed
    .filter((v) => old.get(v.id)?.name !== v.name)
    .map((v) => {
      let name: string;
      do {
        name = randomUUID();
      } while (names.has(name));
      names.add(name);
      return { id: v.id, name };
    });
  if (renames.length)
    await db.execute(sql`UPDATE product_variants v SET name=x.name
 FROM jsonb_to_recordset(${JSON.stringify(renames)}::jsonb) AS x(id uuid,name text)
 WHERE v.product_id=${before.id} AND v.id=x.id`);
  if (changed.length)
    await db.execute(sql`UPDATE product_variants v SET name=x.name,price=x.price,
 is_active=x."isActive",sort_order=x."sortOrder",updated_at=clock_timestamp()
 FROM jsonb_to_recordset(${JSON.stringify(changed)}::jsonb) AS x(id uuid,name text,price int,"isActive" boolean,"sortOrder" int)
 WHERE v.product_id=${before.id} AND v.id=x.id`);
  if (added.length)
    await db
      .insert(productVariants)
      .values(added.map((v) => ({ ...v, productId: before.id })));
}

export async function persistProductEdit(
  db: NodePgDatabase,
  edit: ProductEdit,
) {
  const { before, next, hideOnly } = edit;
  if (!hideOnly) await lockReferencesForEdit(db, edit);
  const [row] = await db
    .select()
    .from(products)
    .where(eq(products.id, before.id))
    .for('update');
  if (!row) throw new ProductMissing();
  if (
    row.version !== before.version ||
    row.brandId !== before.brandId ||
    row.categoryId !== before.categoryId ||
    row.status !== before.status ||
    row.name !== before.name ||
    row.description !== before.description
  )
    throw new ProductEditConflict('PRODUCT_VERSION_CONFLICT');
  if (!hideOnly) await lockChildren(db, edit);
  const variantsChanged = !isDeepStrictEqual(before.variants, next.variants);
  const imagesChanged = !isDeepStrictEqual(before.images, next.images);
  if (
    !variantsChanged &&
    !imagesChanged &&
    row.name === next.name &&
    row.description === next.description &&
    row.categoryId === next.categoryId &&
    row.status === next.status
  )
    return { id: row.id, version: row.version, updatedAt: before.updatedAt };
  try {
    const [saved] = await db
      .update(products)
      .set({
        name: next.name,
        description: next.description,
        categoryId: next.categoryId,
        status: next.status,
        version: randomUUID(),
        updatedAt: sql`clock_timestamp()`,
      })
      .where(eq(products.id, row.id))
      .returning({
        id: products.id,
        version: products.version,
        updatedAt: sql<string>`to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      });
    if (variantsChanged) await saveVariants(db, edit);
    if (imagesChanged) {
      await db.delete(productImages).where(eq(productImages.productId, row.id));
      await db.insert(productImages).values(
        next.images.map(({ id, key, sortOrder }) => ({
          id,
          objectKey: key,
          sortOrder,
          productId: row.id,
        })),
      );
    }
    return saved;
  } catch (error) {
    if (constraintName(error, '23505') === 'products_brand_name')
      throw new ProductNameConflict();
    throw error;
  }
}
