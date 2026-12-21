import type {
  ProductCategory,
  ProductType,
} from '../../../domain/product-category';
export class CreateProductCategoryCommand {
  constructor(
    readonly name: string,
    readonly parentId: string | null = null,
    readonly sortOrder?: number,
    readonly productType?: ProductType,
  ) {}
}
export type ProductCategoryResult = ProductCategory & {
  version: string;
  isEffectivelyActive: boolean;
  hasProducts: boolean;
  depth: number;
  isLeaf: boolean;
  isActive: boolean;
};
