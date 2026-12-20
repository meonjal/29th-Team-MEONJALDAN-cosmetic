import { sql } from 'drizzle-orm';
import { Injectable, Logger } from '@nestjs/common';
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
        version: categories.version,
        hasProducts: sql<boolean>`EXISTS(SELECT FROM products p WHERE p.category_id=product_categories.id)`,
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
    const visited = new Set<string>();
    function visit(
      parentId: string | null,
      depth: number,
      parentActive: boolean,
      type?: ProductCategoryResult['productType'],
    ) {
      for (const row of children.get(parentId) ?? []) {
        if (
          depth > 3 ||
          visited.has(row.id) ||
          (type && row.productType !== type)
        )
          continue;
        visited.add(row.id);
        const isEffectivelyActive = parentActive && row.isActive;
        result.push({
          ...row,
          depth,
          isLeaf: !children.has(row.id),
          isEffectivelyActive,
        });
        visit(row.id, depth + 1, isEffectivelyActive, row.productType);
      }
    }
    visit(null, 1, true);
    if (visited.size !== rows.length)
      Logger.error(
        '잘못된 분류 경로 제외: ' + (rows.length - visited.size),
        'ProductCategoryQueryAdapter',
      );
    return result;
  }
}
