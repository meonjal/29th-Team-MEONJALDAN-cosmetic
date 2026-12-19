import {
  editProduct,
  PRODUCT_STATUSES,
  type EditableProduct,
} from './product-edit';
const option = {
  id: 'v',
  name: '기본',
  isDefault: true,
  isActive: true,
  price: 0,
  sortOrder: 0,
};
const row: EditableProduct = {
  version: 'v1',
  name: '기존',
  description: null,
  categoryId: 'cat',
  status: 'ACTIVE',
  variants: [option],
  images: [{ id: 'photo', key: 'products/a.png', sortOrder: 0 }],
};
const input = { version: row.version };
it('상태 전이표 전체와 같은 상태 재저장을 검사한다', () => {
  const allowed = [
    'DRAFT-ACTIVE',
    'ACTIVE-INACTIVE',
    'ACTIVE-DISCONTINUED',
    'INACTIVE-ACTIVE',
    'INACTIVE-DISCONTINUED',
    'DISCONTINUED-INACTIVE',
  ];
  for (const from of PRODUCT_STATUSES)
    for (const to of PRODUCT_STATUSES) {
      const run = () =>
        editProduct({ ...row, status: from }, { ...input, status: to });
      if (from === to || allowed.includes(from + '-' + to))
        expect(run().status).toBe(to);
      else expect(run).toThrow();
    }
});
it('활성 기본 옵션과 일반 옵션을 함께 노출하지 않는다', () => {
  const named = { ...option, id: undefined, name: '색상', isDefault: false };
  expect(() =>
    editProduct(row, { ...input, variants: [option, named] }),
  ).toThrow();
  expect(
    editProduct(row, {
      ...input,
      variants: [{ ...option, isActive: false }, named],
    }).variants[0].id,
  ).toBe('v');
  expect(() =>
    editProduct(row, { ...input, variants: [{ ...option, isActive: false }] }),
  ).toThrow();
});
