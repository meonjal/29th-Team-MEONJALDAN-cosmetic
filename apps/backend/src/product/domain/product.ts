import { randomUUID } from 'node:crypto';

export class InvalidProduct extends Error {}
export type ProductInput = {
  brandId: string;
  categoryId: string;
  name: string;
  description?: string;
  variants: readonly { name?: string; price?: number | null }[];
  images: readonly { objectKey: string }[];
};

export function label(value: string, max: number) {
  const name = value?.trim();
  if (!name || name.includes('\0') || Array.from(name).length > max)
    throw new InvalidProduct('상품명 또는 옵션명이 올바르지 않습니다.');
  return name;
}

export class Product {
  private constructor(
    readonly id: string,
    readonly brandId: string,
    readonly categoryId: string,
    readonly name: string,
    readonly description: string | null,
    readonly variants: readonly {
      id: string;
      name: string;
      price: number | null;
      isDefault: boolean;
      sortOrder: number;
    }[],
    readonly images: readonly {
      id: string;
      objectKey: string;
      sortOrder: number;
    }[],
  ) {}
  static register(input: ProductInput) {
    if (!input.variants?.length || !input.images?.length)
      throw new InvalidProduct('옵션과 이미지를 각각 하나 이상 등록하세요.');
    if (input.images.length > 20 || input.variants.length > 500)
      throw new InvalidProduct(
        '상품당 이미지는 20장, 옵션은 500개까지 등록할 수 있습니다.',
      );
    const names = new Set<string>();
    const variants = input.variants.map((v, sortOrder) => {
      const isDefault = v.name === undefined;
      if (isDefault && input.variants.length !== 1)
        throw new InvalidProduct('여러 옵션은 각각 이름이 필요합니다.');
      const name = isDefault ? '기본' : label(v.name ?? '', 100);
      if (names.has(name)) throw new InvalidProduct('옵션 이름이 중복됩니다.');
      names.add(name);
      const price = v.price ?? null;
      validatePrice(price);
      return { id: randomUUID(), name, price, isDefault, sortOrder };
    });
    const keys = new Set<string>();
    const images = input.images.map(({ objectKey }, sortOrder) => {
      if (!validProductImageKey(objectKey) || keys.has(objectKey))
        throw new InvalidProduct(
          '상품 이미지 키가 올바르지 않거나 중복됩니다.',
        );
      keys.add(objectKey);
      return { id: randomUUID(), objectKey, sortOrder };
    });
    if (input.description?.includes('\0'))
      throw new InvalidProduct('상품 설명이 올바르지 않습니다.');
    return new Product(
      randomUUID(),
      input.brandId,
      input.categoryId,
      label(input.name, 200),
      input.description?.trim() || null,
      variants,
      images,
    );
  }
}

export function productImageUpload(contentType: string, contentLength: number) {
  const ext = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ]).get(contentType);
  if (
    !ext ||
    !Number.isInteger(contentLength) ||
    contentLength < 1 ||
    contentLength > 10485760
  )
    throw new InvalidProduct('상품 이미지 형식 또는 크기가 올바르지 않습니다.');
  return {
    key: 'products/' + randomUUID() + '.' + ext,
    contentType,
    contentLength,
  };
}

export function validProductImageKey(objectKey: string) {
  return (
    typeof objectKey === 'string' &&
    objectKey.length <= 1024 &&
    /^products\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|png|webp)$/.test(objectKey)
  );
}

export function validatePrice(price: number | null) {
  if (
    price !== null &&
    (!Number.isInteger(price) || price < 0 || price > 2147483647)
  )
    throw new InvalidProduct('가격은 0 이상의 원 단위 정수여야 합니다.');
}
