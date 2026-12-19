import { Injectable, Logger } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import { validProductImageKey } from '../domain/product';
import type {
  AdminProductQueryUseCase,
  AdminProductSearch,
  SelectionBlockReason,
} from './inbound/admin-product-query.usecase';
import {
  AdminProductQueryPort,
  type AdminProductRow,
} from './outbound/admin-product-query.port';

export function selectionBlockReasons(row: AdminProductRow) {
  const reasons: SelectionBlockReason[] = [];
  if (row.status !== 'ACTIVE') reasons.push('PRODUCT_NOT_ACTIVE');
  if (row.brandName === null) reasons.push('BRAND_MISSING');
  if (!row.categoryPath.length) reasons.push('CATEGORY_PATH_INVALID');
  if (row.categoryPath.some((c) => !c.isActive))
    reasons.push('CATEGORY_INACTIVE');
  if (row.hasChildren) reasons.push('CATEGORY_NOT_LEAF');
  if (!row.activeVariantCount) reasons.push('NO_ACTIVE_VARIANT');
  return reasons;
}
@Injectable()
export class AdminProductQueryService implements AdminProductQueryUseCase {
  private readonly logger = new Logger(AdminProductQueryService.name);
  constructor(
    private readonly query: AdminProductQueryPort,
    private readonly storage: ObjectStoragePort,
  ) {}
  async list(input: AdminProductSearch) {
    const rows = await this.query.list(input);
    const last = rows[input.limit - 1];
    const next =
      rows.length > input.limit ? { at: last.createdAt, id: last.id } : null;
    const urls = new Map<string, Promise<string>>();
    const items = await Promise.all(
      rows.slice(0, input.limit).map(async (row) => {
        const coverImageUrl = await this.image(
          row.images[0]?.key,
          row.id,
          urls,
        );
        return this.summary(row, coverImageUrl);
      }),
    );
    return { items, next };
  }
  async detail(productId: string) {
    const row = await this.query.detail(productId);
    if (!row) return null;
    const urls = new Map<string, Promise<string>>();
    if (!row.images.length) this.logger.error('상품 사진 누락: ' + row.id);
    const images = await Promise.all(
      row.images.map(async ({ id, key, sortOrder }) => ({
        id,
        sortOrder,
        url: await this.image(key, row.id, urls),
      })),
    );
    const reasons = selectionBlockReasons(row);
    return {
      ...this.summary(row, images[0]?.url ?? null),
      version: row.version,
      description: row.description,
      images,
      variants: row.variants,
      isSelectable: !reasons.length,
      selectionBlockReasons: reasons,
    };
  }
  private summary(row: AdminProductRow, coverImageUrl: string | null) {
    const {
      id,
      name,
      status,
      brandId,
      brandName,
      categoryId,
      productType,
      categoryPath,
      variantCount,
      activeVariantCount,
      createdAt,
      updatedAt,
    } = row;
    if (brandName === null || !categoryPath.length)
      this.logger.error('상품 참조 오류: ' + id);
    return {
      id,
      name,
      status,
      brandId,
      brandName,
      categoryId,
      productType,
      categoryPath,
      variantCount,
      activeVariantCount,
      createdAt,
      updatedAt,
      coverImageUrl,
    };
  }
  private image(
    key: string | undefined,
    id: string,
    urls: Map<string, Promise<string>>,
  ) {
    if (!key || !validProductImageKey(key)) {
      this.logger.error('상품 사진 키 오류: ' + id);
      return null;
    }
    const url = urls.get(key) ?? this.storage.presignGet(key, 300);
    urls.set(key, url);
    return url;
  }
}
