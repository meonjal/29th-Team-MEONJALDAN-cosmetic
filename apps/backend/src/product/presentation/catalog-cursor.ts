import { createHash } from 'node:crypto';
import { isUUID } from 'class-validator';
import { ApiHttpException } from '../../app/http/error-response';
import type {
  AdminProductFilters,
  ProductFilters,
  ProductPosition,
  VariantPosition,
} from '../application';

export function adminProductScope({
  query,
  productId,
  brandId,
  categoryId,
  status,
}: AdminProductFilters) {
  return (
    'admin-products-v1:' +
    createHash('sha256')
      .update(JSON.stringify([query, productId, brandId, categoryId, status]))
      .digest('base64url')
  );
}
export function searchScope({
  query,
  brandId,
  categoryId,
  productType,
}: ProductFilters) {
  return (
    'products-v1:' +
    createHash('sha256')
      .update(JSON.stringify([query, brandId, categoryId, productType]))
      .digest('base64url')
  );
}
export function variantScope(productId: string) {
  return 'variants-v1:' + productId;
}
export function encodeCatalogCursor(
  scope: string,
  pos: ProductPosition | VariantPosition,
) {
  return Buffer.from(
    [scope, 'at' in pos ? pos.at : pos.sortOrder, pos.id].join('|'),
  ).toString('base64url');
}
function invalid(): never {
  throw new ApiHttpException(
    400,
    'CATALOG_CURSOR_INVALID',
    '상품 조회 커서가 올바르지 않습니다.',
  );
}
export function productCursor(scope: string, cursor: string) {
  const [, at, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const date = new Date(at);
  if (
    !isUUID(id, '4') ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(at) ||
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() < 1 ||
    date.toISOString().slice(0, 23) !== at.slice(0, 23) ||
    encodeCatalogCursor(scope, { at, id }) !== cursor
  )
    invalid();
  return { at, id };
}
export function variantCursor(scope: string, cursor: string) {
  const [, value, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const sortOrder = Number(value);
  if (
    !isUUID(id, '4') ||
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > 2147483647 ||
    encodeCatalogCursor(scope, { sortOrder, id }) !== cursor
  )
    invalid();
  return { sortOrder, id };
}
