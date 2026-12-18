import type { ProductType } from '../../domain/product-category';
export type CatalogCategory = {
  id: string;
  name: string;
  parentId: string | null;
  productType: ProductType;
  depth: number;
  isLeaf: boolean;
};
export abstract class ListCatalogProductCategoriesUseCase {
  abstract list(productType?: ProductType): Promise<CatalogCategory[]>;
}
