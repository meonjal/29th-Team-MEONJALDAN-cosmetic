import { ProductCategory } from '../../../domain/product-category';
export class CreateProductCategoryCommand {
  readonly category: ProductCategory;
  constructor(name: string, parentId?: string | null, sortOrder?: number) {
    this.category = ProductCategory.register(name, parentId, sortOrder);
  }
}
export type ProductCategoryResult = ProductCategory & {
  depth: number;
  isLeaf: boolean;
  isActive: boolean;
};
