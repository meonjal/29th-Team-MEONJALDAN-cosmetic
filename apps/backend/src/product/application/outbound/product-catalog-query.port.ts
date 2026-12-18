import type {
  CatalogDetail,
  CatalogFailure,
  CatalogVariant,
  ProductSearch,
  VariantSearch,
} from '../inbound/catalog.usecase';
export type ProductRow = Omit<CatalogDetail, 'coverImageUrl' | 'images'> & {
  at: string;
  images: { id: string; key: string }[];
};
export abstract class ProductCatalogQueryPort {
  abstract products(
    input: ProductSearch,
    id?: string,
  ): Promise<{ error: CatalogFailure | null; items: ProductRow[] }>;
  abstract variants(
    input: VariantSearch,
  ): Promise<(CatalogVariant & { sortOrder: number })[] | null>;
}
