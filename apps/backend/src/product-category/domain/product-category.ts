import { randomUUID } from 'node:crypto';

export const PRODUCT_TYPES = ['COSMETIC', 'DEVICE'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export class InvalidProductCategory extends Error {}

export class ProductCategory {
  private constructor(
    readonly id: string,
    readonly parentId: string | null,
    readonly name: string,
    readonly sortOrder: number,
    readonly productType: ProductType,
  ) {}

  static edit(
    current: CategoryState,
    patch: Partial<CategoryFields>,
  ): CategoryState {
    if (
      patch.name === undefined &&
      patch.isActive === undefined &&
      patch.sortOrder === undefined
    )
      throw new InvalidProductCategory('수정할 항목을 지정하세요.');
    const sortOrder = patch.sortOrder ?? current.sortOrder;
    const name = validateFields(patch.name ?? current.name, sortOrder);
    const isActive = patch.isActive ?? current.isActive;
    if (
      name === current.name &&
      isActive === current.isActive &&
      sortOrder === current.sortOrder
    )
      return current;
    return { name, sortOrder, isActive, version: randomUUID() };
  }

  static register(
    name: string,
    productType: ProductType | undefined,
    parent?: { id: string; productType: ProductType },
    sortOrder = 1000,
  ) {
    name = validateFields(name, sortOrder);
    if (
      parent &&
      productType !== undefined &&
      productType !== parent.productType
    )
      throw new InvalidProductCategory('상위 카테고리와 상품 종류가 다릅니다.');
    const type = parent ? parent.productType : productType;
    if (!type || !PRODUCT_TYPES.includes(type))
      throw new InvalidProductCategory(
        '상품 종류는 COSMETIC 또는 DEVICE여야 합니다.',
      );
    return new ProductCategory(
      randomUUID(),
      parent?.id ?? null,
      name,
      sortOrder,
      type,
    );
  }
}

export type CategoryFields = {
  name: string;
  sortOrder: number;
  isActive: boolean;
};
export type CategoryState = CategoryFields & { version: string };
function validateFields(name: string, sortOrder: number) {
  name = name.trim();
  if (!name || name.includes('\0') || Array.from(name).length > 100)
    throw new InvalidProductCategory('카테고리 이름은 1~100자여야 합니다.');
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647)
    throw new InvalidProductCategory('표시 순서가 올바르지 않습니다.');
  return name;
}
