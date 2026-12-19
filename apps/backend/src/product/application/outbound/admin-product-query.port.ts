import type {
  AdminProductDetail,
  AdminProductSearch,
} from '../inbound/admin-product-query.usecase';

export type AdminProductRow = Omit<
  AdminProductDetail,
  'images' | 'isSelectable' | 'selectionBlockReasons' | 'coverImageUrl'
> & {
  images: { id: string; sortOrder: number; key: string }[];
  hasChildren: boolean;
};
export abstract class AdminProductQueryPort {
  abstract list(input: AdminProductSearch): Promise<AdminProductRow[]>;
  abstract detail(productId: string): Promise<AdminProductRow | null>;
}
