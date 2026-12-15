import { InvalidProduct, Product, productImageUpload } from './product';
import { randomUUID } from 'node:crypto';
const input = {
  name: ' 수분크림 ',
  brandId: randomUUID(),
  categoryId: randomUUID(),
  variants: [{ price: 0 }],
  images: [{ objectKey: 'products/cream.jpg' }],
};
it('옵션명이 없으면 기본 옵션을 만들고 0원과 가격 미정을 구분한다', () => {
  const product = Product.register(input);
  expect(product.name).toBe('수분크림');
  expect(product.variants[0]).toMatchObject({
    isDefault: true,
    name: '기본',
    price: 0,
  });
  expect(
    Product.register({ ...input, variants: [{}] }).variants[0].price,
  ).toBeNull();
});
it.each([
  { variants: [] },
  { images: [] },
  { variants: [{ price: -1 }] },
  { variants: [{ price: 1.5 }] },
  { variants: [{}, { name: '21호' }] },
  { variants: [{ name: '21호' }, { name: ' 21호 ' }] },
  { images: [...input.images, ...input.images] },
  { images: [{ objectKey: 'users/photo.jpg' }] },
  { images: [{ objectKey: 'products/../profile.jpg' }] },
])('등록 불가 %j', (change) => {
  expect(() => Product.register({ ...input, ...change })).toThrow(
    InvalidProduct,
  );
});
it('상품 전용 경로에만 서명한다', () => {
  expect(productImageUpload('image/png', 10).key).toMatch(
    /^products\/[a-f0-9-]+\.png$/,
  );
  expect(() => productImageUpload('text/html', 10)).toThrow(InvalidProduct);
  expect(() => productImageUpload('image/png', 10485761)).toThrow(
    InvalidProduct,
  );
});
