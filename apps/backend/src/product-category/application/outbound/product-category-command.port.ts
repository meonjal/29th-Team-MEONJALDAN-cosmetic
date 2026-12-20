import type {
  ProductCategory,
  CategoryState,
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
  abstract lockForEdit(
    id: string,
  ): Promise<(CategoryState & { valid: boolean }) | null>;
  abstract references(
    id: string,
  ): Promise<{ hasChildren: boolean; hasProducts: boolean }>;
  abstract update(id: string, state: CategoryState): Promise<void>;
  abstract remove(id: string): Promise<void>;
}
