import { randomUUID } from 'node:crypto';
import {
  InvalidProduct,
  label,
  validatePrice,
  validProductImageKey,
} from './product';

export const PRODUCT_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'DRAFT',
  'DISCONTINUED',
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
const transitions: Record<ProductStatus, readonly ProductStatus[]> = {
  ACTIVE: ['INACTIVE', 'DISCONTINUED'],
  INACTIVE: ['ACTIVE', 'DISCONTINUED'],
  DRAFT: ['ACTIVE'],
  DISCONTINUED: ['INACTIVE'],
};
type Option = {
  id: string;
  name: string;
  price: number | null;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
};
type Photo = { id: string; key: string; sortOrder: number };
export type EditableProduct = {
  version: string;
  name: string;
  description: string | null;
  categoryId: string;
  status: ProductStatus;
  variants: Option[];
  images: Photo[];
};
export type ProductPatch = {
  version: string;
  name?: string;
  description?: string | null;
  categoryId?: string;
  status?: ProductStatus;
  variants?: (Omit<Option, 'id' | 'sortOrder'> & { id?: string })[];
  images?: { id?: string; objectKey?: string }[];
};
export class ProductEditConflict extends Error {
  constructor(
    readonly code:
      | 'PRODUCT_STATUS_CONFLICT'
      | 'PRODUCT_VERSION_CONFLICT'
      | 'PRODUCT_NOT_PUBLISHABLE',
  ) {
    super(
      {
        PRODUCT_STATUS_CONFLICT: '허용되지 않는 상품 상태 변경입니다.',
        PRODUCT_VERSION_CONFLICT:
          '상품이 변경되었습니다. 최신 상세를 확인하세요.',
        PRODUCT_NOT_PUBLISHABLE: '활성 상품에는 사진과 활성 옵션이 필요합니다.',
      }[code],
    );
  }
}
export class InvalidEdit extends InvalidProduct {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}
function options(
  old: Option[],
  input: NonNullable<ProductPatch['variants']>,
): Option[] {
  if (!input.length || input.length > 500)
    throw new InvalidEdit('variants', '옵션은 1~500개입니다.');
  const remaining = new Map(old.map((v) => [v.id, v]));
  const names = new Set<string>();
  let defaults = 0;
  const result = input.map((item, sortOrder) => {
    const field = 'variants.' + sortOrder;
    const id = item.id?.toLowerCase();
    if (id) {
      const prev = remaining.get(id);
      if (!prev || prev.isDefault !== item.isDefault)
        throw new InvalidEdit(
          field + '.id',
          '옵션의 소속, 중복 여부와 기본 옵션 여부를 확인하세요.',
        );
      remaining.delete(id);
    }
    let name: string;
    try {
      name = label(item.name, 100);
    } catch {
      throw new InvalidEdit(field + '.name', '옵션명은 1~100자입니다.');
    }
    if (item.isDefault && (name !== '기본' || ++defaults > 1))
      throw new InvalidEdit(
        field + '.name',
        '기본 옵션은 이름이 기본인 한 개만 허용합니다.',
      );
    if (names.has(name))
      throw new InvalidEdit(field + '.name', '옵션명이 중복됩니다.');
    names.add(name);
    validatePrice(item.price);
    return {
      id: id ?? randomUUID(),
      name,
      sortOrder,
      price: item.price,
      isDefault: item.isDefault,
      isActive: item.isActive,
    };
  });
  if (remaining.size)
    throw new InvalidEdit('variants', '기존 옵션을 빠짐없이 보내세요.');
  const active = result.filter((v) => v.isActive);
  if (active.length > 1 && active.some((v) => v.isDefault))
    throw new InvalidEdit('variants', '활성 기본 옵션은 단독으로 사용하세요.');
  return result;
}
function photos(
  old: Photo[],
  input: NonNullable<ProductPatch['images']>,
): Photo[] {
  if (!input.length || input.length > 20)
    throw new InvalidEdit('images', '사진은 1~20장입니다.');
  const previous = new Map(old.map((i) => [i.id, i.key]));
  const keys = new Set(old.map((i) => i.key));
  return input.map(({ id, objectKey }, sortOrder) => {
    const field = 'images.' + sortOrder;
    if (id !== undefined && objectKey === undefined) {
      const key = previous.get(id.toLowerCase());
      if (!key || !validProductImageKey(key))
        throw new InvalidEdit(
          field + '.id',
          '잘못된 사진 ID 또는 중복 사진입니다.',
        );
      previous.delete(id.toLowerCase());
      return { id: id.toLowerCase(), key, sortOrder };
    }
    if (
      id !== undefined ||
      !objectKey ||
      !validProductImageKey(objectKey) ||
      keys.has(objectKey)
    )
      throw new InvalidEdit(
        field + '.objectKey',
        '신규 사진은 중복되지 않는 업로드 키만 보내세요.',
      );
    keys.add(objectKey);
    return { id: randomUUID(), key: objectKey, sortOrder };
  });
}
export function editsContent(patch: ProductPatch) {
  return [
    patch.name,
    patch.description,
    patch.categoryId,
    patch.variants,
    patch.images,
  ].some((v) => v !== undefined);
}
export function editProduct(
  current: EditableProduct,
  patch: ProductPatch,
): EditableProduct {
  if (current.version !== patch.version.toLowerCase())
    throw new ProductEditConflict('PRODUCT_VERSION_CONFLICT');
  const status = patch.status ?? current.status;
  const editing = editsContent(patch);
  if (!editing && !patch.status)
    throw new InvalidEdit('version', '변경할 항목을 보내세요.');
  if (
    (status !== current.status &&
      !transitions[current.status].includes(status)) ||
    (current.status === 'DISCONTINUED' && editing)
  )
    throw new ProductEditConflict('PRODUCT_STATUS_CONFLICT');
  if (patch.description?.includes('\0'))
    throw new InvalidEdit('description', '설명이 올바르지 않습니다.');
  const variants = patch.variants
    ? options(current.variants, patch.variants)
    : current.variants;
  const images = patch.images
    ? photos(current.images, patch.images)
    : current.images;
  if (
    status === 'ACTIVE' &&
    (!variants.some((v) => v.isActive) ||
      !images.length ||
      images.some((i) => !validProductImageKey(i.key)))
  )
    throw new ProductEditConflict('PRODUCT_NOT_PUBLISHABLE');
  return {
    version: current.version,
    status,
    name: patch.name === undefined ? current.name : label(patch.name, 200),
    description:
      patch.description === undefined
        ? current.description
        : patch.description?.trim() || null,
    categoryId: patch.categoryId?.toLowerCase() ?? current.categoryId,
    variants,
    images,
  };
}
