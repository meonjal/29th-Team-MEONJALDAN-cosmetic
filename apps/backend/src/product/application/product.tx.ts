import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { ProductCommandPort } from './outbound/product-command.port';
import {
  ProductCategoryMissing,
  ProductCategoryUnavailable,
  type CreateProductCommand,
} from './index';

@Injectable()
export class ProductTx {
  constructor(private readonly products: ProductCommandPort) {}
  @Transactional()
  async create({ product }: CreateProductCommand) {
    const category = await this.products.lockCategory(product.categoryId);
    if (!category) throw new ProductCategoryMissing();
    if (!category.isActive || category.hasChildren)
      throw new ProductCategoryUnavailable();
    await this.products.insert(product);
    return product;
  }
}
