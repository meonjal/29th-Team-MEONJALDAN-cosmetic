import { ProductCategory, InvalidProductCategory } from './product-category';
it('최상위 종류를 필수로 받고 기본 정렬과 이름 정규화를 적용한다', () => {
  expect(ProductCategory.register(' 향수 ', 'COSMETIC')).toMatchObject({
    parentId: null,
    productType: 'COSMETIC',
    name: '향수',
    sortOrder: 1000,
  });
  expect(() => ProductCategory.register('립', undefined)).toThrow(
    InvalidProductCategory,
  );
  expect(() => ProductCategory.register(' ', 'COSMETIC')).toThrow(
    InvalidProductCategory,
  );
  expect(() =>
    ProductCategory.register('립', 'COSMETIC', undefined, -1),
  ).toThrow(InvalidProductCategory);
});
it('하위는 부모의 종류를 따르고 명시한 값이 다르면 거절한다', () => {
  const root = ProductCategory.register('기기', 'DEVICE');
  for (const type of [undefined, 'DEVICE'] as const)
    expect(ProductCategory.register('피부 관리기', type, root)).toMatchObject({
      parentId: root.id,
      productType: 'DEVICE',
    });
  expect(() =>
    ProductCategory.register('피부 관리기', 'COSMETIC', root),
  ).toThrow(InvalidProductCategory);
});

it('정규화 후 같은 값은 버전을 유지하고 0과 false는 저장한다', () => {
  const current = { name: '립', sortOrder: 20, isActive: true, version: 'v1' };
  expect(ProductCategory.edit(current, { name: ' 립 ' })).toBe(current);
  const changed = ProductCategory.edit(current, {
    sortOrder: 0,
    isActive: false,
  });
  expect(changed).toMatchObject({ name: '립', sortOrder: 0, isActive: false });
  expect(changed.version).not.toBe(current.version);
  expect(() => ProductCategory.edit(current, {})).toThrow(
    InvalidProductCategory,
  );
});
