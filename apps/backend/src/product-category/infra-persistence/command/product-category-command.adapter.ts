import { lockCategoryPath } from '../../../app/category-path';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { eq, sql } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { productCategories as categories, products } from '../../../app/schema';
import type {
  ProductCategory,
  CategoryState,
} from '../../domain/product-category';
import type { ProductCategoryCommandPort } from '../../application/outbound/product-category-command.port';
import { CategoryNameConflict } from '../../application/product-category.errors';

@Injectable()
export class ProductCategoryCommandAdapter implements ProductCategoryCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async lockParent(id: string) {
    const db = this.host.tx;
    const path = await lockCategoryPath(db, id, 'update');
    if (!path) return null;
    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.categoryId, id))
      .limit(1);
    return {
      depth: path.depth,
      productType: path.productType,
      isActive: path.isEffectivelyActive,
      hasProducts: !!product,
    };
  }
  async insert(category: ProductCategory) {
    try {
      const [saved] = await this.host.tx
        .insert(categories)
        .values({ ...category })
        .returning({ version: categories.version });
      return saved.version;
    } catch (error) {
      if (constraintName(error, '23505') === 'product_categories_sibling_name')
        throw new CategoryNameConflict();
      throw error;
    }
  }

  async lockForEdit(id: string) {
    const db = this.host.tx;
    const path = await lockCategoryPath(db, id, 'update');
    if (!path) return null;
    const [row] = await db
      .select({
        version: categories.version,
        name: categories.name,
        isActive: categories.isActive,
        sortOrder: categories.sortOrder,
      })
      .from(categories)
      .where(eq(categories.id, id));
    return { ...row, valid: path.valid };
  }
  async references(id: string) {
    // 잠금을 획득한 뒤 새 스냅샷에서 비활성 자식과 단종 상품도 확인한다.
    return (
      await this.host.tx.execute<{
        hasChildren: boolean;
        hasProducts: boolean;
      }>(sql`
    SELECT EXISTS(SELECT FROM product_categories WHERE parent_id=${id}) AS "hasChildren",
    EXISTS(SELECT FROM products WHERE category_id=${id}) AS "hasProducts"`)
    ).rows[0];
  }
  async update(id: string, state: CategoryState) {
    try {
      await this.host.tx
        .update(categories)
        .set({ ...state, updatedAt: sql`clock_timestamp()` })
        .where(eq(categories.id, id));
    } catch (error) {
      if (constraintName(error, '23505') === 'product_categories_sibling_name')
        throw new CategoryNameConflict();
      throw error;
    }
  }
  async remove(id: string) {
    await this.host.tx.delete(categories).where(eq(categories.id, id));
  }
}
