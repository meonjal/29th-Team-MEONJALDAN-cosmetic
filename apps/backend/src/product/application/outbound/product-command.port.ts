import type { Product } from '../../domain/product';
export abstract class ProductCommandPort {
  abstract lockBrand(id: string): Promise<boolean>;
  abstract lockCategory(
    id: string,
  ): Promise<{ isActive: boolean; hasChildren: boolean } | null>;
  abstract insert(product: Product): Promise<void>;
}
