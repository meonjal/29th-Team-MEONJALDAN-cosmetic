import type { ProductEditResult } from '../inbound/admin-product.usecase';
import type { EditableProduct } from '../../domain/product-edit';
import type { AdminProductRow } from './admin-product-query.port';
import type { Product } from '../../domain/product';
export type ProductEdit = {
  before: AdminProductRow;
  next: EditableProduct;
  hideOnly: boolean;
};
export abstract class ProductCommandPort {
  abstract lockBrand(id: string): Promise<boolean>;
  abstract lockCategory(
    id: string,
  ): Promise<{ isActive: boolean; hasChildren: boolean } | null>;
  abstract saveEdit(edit: ProductEdit): Promise<ProductEditResult>;
  abstract insert(product: Product): Promise<void>;
}
