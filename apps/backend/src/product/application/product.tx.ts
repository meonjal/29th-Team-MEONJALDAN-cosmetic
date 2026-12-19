import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import {
  ProductCommandPort,
  type ProductEdit,
} from './outbound/product-command.port';
import {
  ProductCategoryMissing,
  ProductBrandMissing,
  ProductCategoryUnavailable,
  type CreateProductCommand,
} from './index';

@Injectable()
export class ProductTx {
  constructor(private readonly products: ProductCommandPort) {}
  @Transactional()
  async update(edit: ProductEdit) {
    return this.products.saveEdit(edit);
  }
  @Transactional()
  async create({ product }: CreateProductCommand) {
    // 브랜드를 먼저 잠그되 기존 분류 오류 우선순위를 유지한다.
    const hasBrand = await this.products.lockBrand(product.brandId);
    const category = await this.products.lockCategory(product.categoryId);
    if (!category) throw new ProductCategoryMissing();
    if (!category.isActive || category.hasChildren)
      throw new ProductCategoryUnavailable();
    if (!hasBrand) throw new ProductBrandMissing();
    await this.products.insert(product);
    return product;
  }
}
