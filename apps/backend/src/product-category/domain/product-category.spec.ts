import { ProductCategory, InvalidProductCategory } from './product-category';
it('최상위 기본값과 이름 정규화를 적용한다', () => {
  expect(ProductCategory.register(' 향수 ')).toMatchObject({
    parentId: null,
    name: '향수',
    sortOrder: 1000,
  });
  expect(() => ProductCategory.register(' ')).toThrow(InvalidProductCategory);
  expect(() => ProductCategory.register('립', null, -1)).toThrow(
    InvalidProductCategory,
  );
});
