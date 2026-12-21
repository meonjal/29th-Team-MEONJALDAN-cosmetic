import { ProductCategory } from '../domain/product-category';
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
  async create({
    name,
    parentId,
    sortOrder,
    productType,
  }: CreateProductCategoryCommand) {
    let depth = 1;
    let parentCategory;
    if (parentId !== null) {
      const parent = await this.categories.lockParent(parentId);
      if (!parent) throw new CategoryParentMissing();
      if (parent.depth >= 3 || !parent.isActive || parent.hasProducts)
        throw new CategoryParentUnavailable();
      depth = parent.depth + 1;
      parentCategory = { id: parentId, productType: parent.productType };
    }
    const category = ProductCategory.register(
      name,
      productType,
      parentCategory,
      sortOrder,
    );
    const version = await this.categories.insert(category);
    return {
      ...category,
      version,
      hasProducts: false,
      isEffectivelyActive: true,
      depth,
      isLeaf: true,
      isActive: true,
    };
  }
}
