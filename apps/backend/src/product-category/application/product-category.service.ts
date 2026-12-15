import { Injectable } from '@nestjs/common';
import type {
  AdminProductCategoryUseCase,
  CreateProductCategoryCommand,
} from './index';
import { ProductCategoryTx } from './product-category.tx';
import { ProductCategoryQueryPort } from './outbound/product-category-query.port';
@Injectable()
export class ProductCategoryService implements AdminProductCategoryUseCase {
  constructor(
    private readonly tx: ProductCategoryTx,
    private readonly queries: ProductCategoryQueryPort,
  ) {}
  create(command: CreateProductCategoryCommand) {
    return this.tx.create(command);
  }
  list() {
    return this.queries.list();
  }
}
