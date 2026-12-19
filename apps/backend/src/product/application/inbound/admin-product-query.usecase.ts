import type { ProductType } from '../../../product-category/application';
import type { ProductPosition } from './catalog.usecase';

export const PRODUCT_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'DRAFT',
  'DISCONTINUED',
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const SELECTION_BLOCK_REASONS = [
  'PRODUCT_NOT_ACTIVE',
  'BRAND_MISSING',
  'CATEGORY_PATH_INVALID',
  'CATEGORY_INACTIVE',
  'CATEGORY_NOT_LEAF',
  'NO_ACTIVE_VARIANT',
] as const;
export type SelectionBlockReason = (typeof SELECTION_BLOCK_REASONS)[number];
export type AdminProductFilters = {
  query: string;
  productId?: string;
  brandId?: string;
  categoryId?: string;
  status?: ProductStatus;
};
export type AdminProductSearch = AdminProductFilters & {
  limit: number;
  after?: ProductPosition;
};
export type AdminProductSummary = {
  id: string;
  name: string;
  status: ProductStatus;
  brandId: string;
  brandName: string | null;
  categoryId: string;
  productType: ProductType | null;
  categoryPath: { id: string; name: string; isActive: boolean }[];
  createdAt: string;
  updatedAt: string;
  variantCount: number;
  activeVariantCount: number;
  coverImageUrl: string | null;
};
export type AdminProductDetail = AdminProductSummary & {
  version: string;
  description: string | null;
  isSelectable: boolean;
  selectionBlockReasons: SelectionBlockReason[];
  images: { id: string; sortOrder: number; url: string | null }[];
  variants: {
    id: string;
    name: string;
    price: number | null;
    sortOrder: number;
    isActive: boolean;
    isDefault: boolean;
  }[];
};
export abstract class AdminProductQueryUseCase {
  abstract list(
    input: AdminProductSearch,
  ): Promise<{ items: AdminProductSummary[]; next: ProductPosition | null }>;
  abstract detail(productId: string): Promise<AdminProductDetail | null>;
}
