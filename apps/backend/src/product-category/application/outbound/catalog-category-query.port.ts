import type { CatalogCategory } from '../inbound/catalog-categories.usecase';
import type { ProductType } from '../../domain/product-category';
export abstract class CatalogCategoryQueryPort {
  abstract find(productType?: ProductType): Promise<CatalogCategory[]>;
}
