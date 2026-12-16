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
    const [parent] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id))
      .for('update');
    if (!parent) return null;
    const [product] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.categoryId, id))
      .limit(1);
    let depth = 1;
    if (parent.parentId) {
      const [ancestor] = await db
        .select()
        .from(categories)
        .where(eq(categories.id, parent.parentId));
      depth = ancestor.parentId ? 3 : 2;
    }
    return {
      productType: parent.productType,
      depth,
      hasProducts: !!product,
      isActive: parent.isActive,
    };
  }
  async insert(category: ProductCategory) {
    try {
      await this.host.tx.insert(categories).values({ ...category });
    } catch (error) {
      if (constraintName(error, '23505') === 'product_categories_sibling_name')
        throw new CategoryNameConflict();
      throw error;
    }
  }
}
