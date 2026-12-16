import { randomUUID } from 'node:crypto';
export class InvalidProductCategory extends Error {}
export class ProductCategory {
  private constructor(
    readonly id: string,
    readonly parentId: string | null,
    readonly name: string,
    readonly sortOrder: number,
  ) {}
  static register(
    name: string,
    parentId: string | null = null,
    sortOrder = 1000,
  ) {
    name = name.trim();
    if (!name || name.includes('\0') || Array.from(name).length > 100)
      throw new InvalidProductCategory('카테고리 이름은 1~100자여야 합니다.');
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647)
      throw new InvalidProductCategory('표시 순서가 올바르지 않습니다.');
    return new ProductCategory(randomUUID(), parentId, name, sortOrder);
  }
}
