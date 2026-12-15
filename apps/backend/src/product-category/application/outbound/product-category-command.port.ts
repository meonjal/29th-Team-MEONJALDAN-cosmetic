import type { ProductCategory } from '../../domain/product-category';
export abstract class ProductCategoryCommandPort {
  abstract lockParent(
    id: string,
  ): Promise<{ depth: number; isActive: boolean; hasProducts: boolean } | null>;
  abstract insert(category: ProductCategory): Promise<void>;
}
