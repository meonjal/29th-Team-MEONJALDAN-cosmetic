import type { ProductCategoryResult } from '../inbound/dto/create-product-category.dto';
export abstract class ProductCategoryQueryPort {
  abstract list(): Promise<ProductCategoryResult[]>;
}
