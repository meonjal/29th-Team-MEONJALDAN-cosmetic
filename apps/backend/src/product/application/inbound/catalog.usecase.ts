import type { ProductType } from '../../../product-category/application';
export type ProductFilters = {
  query: string;
  brandId?: string;
  categoryId?: string;
  productType?: ProductType;
};
export type ProductPosition = { at: string; id: string };
export type VariantPosition = { sortOrder: number; id: string };
export type ProductSearch = ProductFilters & {
  limit: number;
  after?: ProductPosition;
};
export type VariantSearch = {
  productId: string;
  limit: number;
  after?: VariantPosition;
};
export type CatalogLabel = { id: string; name: string };
export type CatalogVariant = {
  id: string;
  name: string | null;
  price: number | null;
  isDefault: boolean;
};
export type CatalogSummary = CatalogLabel & {
  brand: CatalogLabel;
  category: CatalogLabel;
  productType: ProductType;
  coverImageUrl: string | null;
  variantCount: number;
  soleVariant: CatalogVariant | null;
};
export type CatalogDetail = CatalogSummary & {
  description: string | null;
  categoryPath: CatalogLabel[];
  images: { id: string; url: string | null }[];
};
export type CatalogFailure =
  | 'CATALOG_PRODUCT_NOT_FOUND'
  | 'CATALOG_BRAND_NOT_FOUND'
  | 'CATALOG_CATEGORY_NOT_FOUND'
  | 'CATALOG_FILTER_MISMATCH';
export class CatalogError extends Error {
  constructor(readonly code: CatalogFailure) {
    super(
      {
        CATALOG_PRODUCT_NOT_FOUND: '선택 가능한 상품을 찾을 수 없습니다.',
        CATALOG_BRAND_NOT_FOUND: '브랜드를 찾을 수 없습니다.',
        CATALOG_CATEGORY_NOT_FOUND: '분류를 찾을 수 없습니다.',
        CATALOG_FILTER_MISMATCH: '상품 종류와 분류가 일치하지 않습니다.',
      }[code],
    );
  }
}
export abstract class ListCatalogProductsUseCase {
  abstract list(
    input: ProductSearch,
  ): Promise<{ items: CatalogSummary[]; next: ProductPosition | null }>;
}
export abstract class GetCatalogProductUseCase {
  abstract detail(id: string): Promise<CatalogDetail>;
}
export abstract class ListCatalogProductVariantsUseCase {
  abstract variants(
    input: VariantSearch,
  ): Promise<{ items: CatalogVariant[]; next: VariantPosition | null }>;
}
