import { lockCategoryPath } from '../../../app/category-path';
import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { eq } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { productCategories as categories, products } from '../../../app/schema';
import type { ProductCategory } from '../../domain/product-category';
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
}
