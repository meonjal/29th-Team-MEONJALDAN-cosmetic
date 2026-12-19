import {
  AdminProductQueryService,
  selectionBlockReasons,
} from './admin-product-query.service';
import type { AdminProductRow } from './outbound/admin-product-query.port';

const row: AdminProductRow = {
  id: 'product',
  version: 'version',
  name: '수분 크림',
  brandId: 'brand',
  brandName: '봄',
  categoryId: 'leaf',
  categoryPath: [{ id: 'leaf', name: '크림', isActive: true }],
  status: 'ACTIVE',
  description: null,
  productType: 'COSMETIC',
  hasChildren: false,
  variantCount: 1,
  activeVariantCount: 1,
  variants: [],
  images: [{ id: 'image', key: 'products/test.jpg', sortOrder: 0 }],
  createdAt: '2026-12-18T03:00:00.000012Z',
  updatedAt: '2026-12-18T03:00:00.000012Z',
};
it('말단 여부와 비활성 경로, 상품 상태, 활성 옵션을 각각 확인한다', () => {
  expect(selectionBlockReasons(row)).toEqual([]);
  expect(
    selectionBlockReasons({
      ...row,
      hasChildren: true,
      status: 'INACTIVE',
      categoryPath: [{ ...row.categoryPath[0], isActive: false }],
      activeVariantCount: 0,
    }),
  ).toEqual([
    'PRODUCT_NOT_ACTIVE',
    'CATEGORY_INACTIVE',
    'CATEGORY_NOT_LEAF',
    'NO_ACTIVE_VARIANT',
  ]);
});
it('관리 목록은 대표 사진만 중복 없이 서명하고 마지막 반환 시각을 보존한다', async () => {
  const presignGet = jest.fn().mockResolvedValue('signed');
  const service = new AdminProductQueryService(
    {
      list: async () => [
        row,
        { ...row, id: 'second' },
        {
          ...row,
          id: 'third',
          images: [{ id: 'other', key: 'products/third.jpg', sortOrder: 0 }],
        },
      ],
      detail: async () => null,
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
  expect(result.next).toEqual({ at: row.createdAt, id: 'second' });
  expect(presignGet).toHaveBeenCalledTimes(1);
  expect(presignGet).toHaveBeenCalledWith('products/test.jpg', 300);
  expect(result.items[0]).not.toHaveProperty('images');
  expect(result.items[0]).not.toHaveProperty('variants');
  expect(await service.detail('missing')).toBeNull();
});
