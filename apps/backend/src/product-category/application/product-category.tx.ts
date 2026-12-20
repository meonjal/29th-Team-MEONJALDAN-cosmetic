import { ProductCategory } from '../domain/product-category';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { ProductCategoryCommandPort } from './outbound/product-category-command.port';
import {
  CategoryParentMissing,
  CategoryConflict,
  CategoryMissing,
  type CategoryPatch,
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

  private async current(id: string, version: string) {
    const row = await this.categories.lockForEdit(id);
    if (!row) throw new CategoryMissing();
    if (row.version !== version.toLowerCase())
      throw new CategoryConflict('CATEGORY_VERSION_CONFLICT');
    if (!row.valid) throw new CategoryConflict('CATEGORY_PATH_INVALID');
    return row;
  }
  @Transactional()
  async update(id: string, patch: CategoryPatch) {
    const current = await this.current(id, patch.version);
    const next = ProductCategory.edit(current, patch);
    if (next.version !== current.version)
      await this.categories.update(id, next);
    return { id: id.toLowerCase(), version: next.version };
  }
  @Transactional()
  async remove(id: string, version: string) {
    const current = await this.current(id, version);
    if (current.isActive) throw new CategoryConflict('CATEGORY_STILL_ACTIVE');
    const refs = await this.categories.references(id);
    if (refs.hasChildren) throw new CategoryConflict('CATEGORY_HAS_CHILDREN');
    if (refs.hasProducts) throw new CategoryConflict('CATEGORY_HAS_PRODUCTS');
    await this.categories.remove(id);
  }
}
