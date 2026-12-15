import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { ProductCategoryCommandPort } from './outbound/product-category-command.port';
import {
  CategoryParentMissing,
  CategoryParentUnavailable,
  type CreateProductCategoryCommand,
} from './index';
@Injectable()
export class ProductCategoryTx {
  constructor(private readonly categories: ProductCategoryCommandPort) {}
  @Transactional()
  async create({ category }: CreateProductCategoryCommand) {
    let depth = 1;
    if (category.parentId !== null) {
      const parent = await this.categories.lockParent(category.parentId);
      if (!parent) throw new CategoryParentMissing();
      if (parent.depth >= 3 || !parent.isActive || parent.hasProducts)
        throw new CategoryParentUnavailable();
      depth = parent.depth + 1;
    }
    await this.categories.insert(category);
    return { ...category, depth, isLeaf: true, isActive: true };
  }
}
