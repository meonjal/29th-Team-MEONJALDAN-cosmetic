import { CatalogService } from './catalog.service';
import type { ProductRow } from './outbound/product-catalog-query.port';

it('반환할 상품의 같은 키만 한 번 서명하고 다음 페이지 행과 내부 키는 숨긴다', async () => {
  const label = { id: 'id', name: '브랜드' };
  const row: ProductRow = {
    ...label,
    at: '2026-12-18T03:00:00.000001Z',
    brand: label,
    category: label,
    categoryPath: [label],
    productType: 'DEVICE',
    description: null,
    images: [{ id: '1', key: 'products/shared.jpg' }],
    variantCount: 2,
    soleVariant: null,
  };
  const items = [
    row,
    { ...row, id: 'second' },
    { ...row, id: 'third', images: [{ id: '2', key: 'products/next.jpg' }] },
  ];
  const presignGet = jest.fn().mockResolvedValue('https://example.org/1');
  const service = new CatalogService(
    {
      products: async () => ({ items, error: null }),
      variants: async () => [],
    },
    {
      presignGet,
      readUpload: jest.fn(),
      writeObject: jest.fn(),
      deleteObject: jest.fn(),
      exists: jest.fn(),
      presignPut: jest.fn(),
    },
  );
  const result = await service.list({ query: '', limit: 2 });
  expect(presignGet).toHaveBeenCalledTimes(1);
  expect(presignGet).toHaveBeenCalledWith('products/shared.jpg', 300);
  expect(result.next).toEqual({ id: 'second', at: row.at });
  expect(result.items[0]).not.toHaveProperty('images');
  expect(result.items[0]).not.toHaveProperty('at');
});
