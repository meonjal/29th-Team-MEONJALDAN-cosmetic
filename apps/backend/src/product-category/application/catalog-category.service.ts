import { Injectable } from '@nestjs/common';
import type {
  CatalogCategory,
  ListCatalogProductCategoriesUseCase,
} from './inbound/catalog-categories.usecase';
import type { ProductType } from '../domain/product-category';
import { CatalogCategoryQueryPort } from './outbound/catalog-category-query.port';
@Injectable()
export class CatalogCategoryService implements ListCatalogProductCategoriesUseCase {
  constructor(private readonly categories: CatalogCategoryQueryPort) {}
  async list(productType?: ProductType) {
    const children = new Map<string | null, CatalogCategory[]>();
    for (const row of await this.categories.find(productType)) {
      const siblings = children.get(row.parentId) ?? [];
      siblings.push(row);
      children.set(row.parentId, siblings);
    }
    const ordered: CatalogCategory[] = [];
    function visit(parent: string | null) {
      for (const row of children.get(parent) ?? []) {
        ordered.push(row);
        visit(row.id);
      }
    }
    visit(null);
    return ordered;
  }
}
