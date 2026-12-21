import type {
  ProductCategory,
  ProductType,
} from '../../domain/product-category';
export abstract class ProductCategoryCommandPort {
  abstract lockParent(id: string): Promise<{
    productType: ProductType;
    depth: number;
    isActive: boolean;
    hasProducts: boolean;
  } | null>;
  abstract insert(category: ProductCategory): Promise<string>;
}
