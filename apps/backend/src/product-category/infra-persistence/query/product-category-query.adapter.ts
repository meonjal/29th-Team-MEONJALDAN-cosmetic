import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import { productCategories as categories } from '../../../app/schema';
import type { ProductCategoryQueryPort } from '../../application/outbound/product-category-query.port';
import type { ProductCategoryResult } from '../../application';
@Injectable()
export class ProductCategoryQueryAdapter implements ProductCategoryQueryPort {
  constructor(private readonly db: Database) {}
  async list() {
    const rows = await this.db.client
      .select({
        id: categories.id,
        productType: categories.productType,
        parentId: categories.parentId,
        name: categories.name,
        sortOrder: categories.sortOrder,
        isActive: categories.isActive,
      })
      .from(categories)
      .orderBy(categories.sortOrder, categories.id);
    const children = new Map<string | null, typeof rows>();
    for (const row of rows) {
      const siblings = children.get(row.parentId) ?? [];
      siblings.push(row);
      children.set(row.parentId, siblings);
    }
    const result: ProductCategoryResult[] = [];
    function visit(parentId: string | null, depth: number) {
      for (const row of children.get(parentId) ?? []) {
        result.push({ ...row, depth, isLeaf: !children.has(row.id) });
        visit(row.id, depth + 1);
      }
    }
    visit(null, 1);
    return result;
  }
}
