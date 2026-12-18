import { randomUUID } from 'node:crypto';
import {
  encodeCatalogCursor,
  productCursor,
  searchScope,
  variantCursor,
  variantScope,
} from './catalog-cursor';

it('한글 검색어와 필터, 마이크로초 정밀도를 유지하고 다른 종류의 커서를 거부한다', () => {
  const filters = { query: '글로우'.repeat(66), brandId: randomUUID() };
  const scope = searchScope(filters);
  const pos = { at: '2026-12-18T03:00:00.000001Z', id: randomUUID() };
  const cursor = encodeCatalogCursor(scope, pos);
  expect(productCursor(scope, cursor)).toEqual(pos);
  expect(() =>
    productCursor(searchScope({ ...filters, query: '' }), cursor),
  ).toThrow();
  expect(() => variantCursor(scope, cursor)).toThrow();
  expect(() =>
    productCursor(
      scope,
      encodeCatalogCursor(scope, { ...pos, at: '2026-02-30T03:00:00.000001Z' }),
    ),
  ).toThrow();
});
it('옵션 순서의 정수 범위와 상품 ID를 확인한다', () => {
  const scope = variantScope(randomUUID());
  for (const sortOrder of [0, 2147483647, -1, 1.5, 2147483648]) {
    const pos = { sortOrder, id: randomUUID() };
    const cursor = encodeCatalogCursor(scope, pos);
    if (sortOrder === 0 || sortOrder === 2147483647)
      expect(variantCursor(scope, cursor)).toEqual(pos);
    else expect(() => variantCursor(scope, cursor)).toThrow();
    expect(() => variantCursor(variantScope(randomUUID()), cursor)).toThrow();
  }
});
