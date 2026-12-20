import { Injectable } from '@nestjs/common';
import type {
  AdminProductCategoryUseCase,
  CategoryPatch,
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
  update(id: string, patch: CategoryPatch) {
    return this.tx.update(id, patch);
  }
  remove(id: string, version: string) {
    return this.tx.remove(id, version);
  }
}
