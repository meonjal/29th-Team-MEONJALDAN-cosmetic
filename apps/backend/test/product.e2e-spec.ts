import { adminFixture } from './admin-fixture';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { postgresEnv, testDatabase } from './test-database';
import { createModuleApp } from '../src/app/http-app';
import { AdminApiModule } from '../src/app/admin-api.module';
import { ObjectStoragePort } from '../src/storage/application';

describe('관리자 상품 카탈로그', () => {
  const env = process.env;
  let auth: Awaited<ReturnType<typeof adminFixture>>['headers'];

  const categories = '/api/admin/product-categories',
    products = '/api/admin/products';
  const brandId = '4d40a9fa-8833-4f30-ba31-000000000001';
  const categoryId = 'a180a1ac-7554-4e0f-ae3a-000000000005';
  const rootId = 'a180a1ac-7554-4e0f-ae3a-000000000001';
  const input = {
    brandId,
    categoryId,
    name: '기본 크림',
    variants: [{ price: 15000 }],
    images: [{ objectKey: 'products/cream.webp' }],
  };
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: ReturnType<typeof testDatabase>;
  const http = () => request(app.getHttpServer());
  const post = (url: string, body: object) =>
    http().post(url).set(auth).send(body);
  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = {
      ...env,
      ...postgresEnv(postgres),

      STORAGE_PROVIDER: 'r2',
      R2_ACCOUNT_ID: '1'.repeat(32),
      R2_ACCESS_KEY_ID: 'testing',
      R2_SECRET_ACCESS_KEY: 'testing-secret',
      R2_BUCKET: 'cosmetic-test',
    };
    app = await createModuleApp(AdminApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    auth = (await adminFixture(app)).headers;
    jest
      .spyOn(app.get(ObjectStoragePort), 'exists')
      .mockImplementation(async (k) => k !== 'products/missing.jpg');
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('관리자 인증과 초기 분류 트리', async () => {
    await http().get(categories).expect(401);
    await http().post(categories).send({ name: '신규' }).expect(401);
    await http().post(products).send(input).expect(401);
    const {
      body: { data },
    } = await http().get(categories).set(auth).expect(200);
    expect(data).toHaveLength(108);
    expect(
      data.filter(
        (row: { productType: string }) => row.productType === 'DEVICE',
      ),
    ).toHaveLength(25);
    expect(data).toContainEqual(
      expect.objectContaining({
        name: 'LED 마스크',
        depth: 3,
        isLeaf: true,
        productType: 'DEVICE',
      }),
    );
    expect(data).toContainEqual(
      expect.objectContaining({
        name: '틴트',
        productType: 'COSMETIC',
        depth: 3,
        isLeaf: true,
      }),
    );
    expect(data).toContainEqual(
      expect.objectContaining({ id: rootId, depth: 1, isLeaf: false }),
    );
  });
  it('최상위 종류를 검증하고 하위 두 단계에 상속한다', async () => {
    for (const productType of [undefined, null, 'OTHER']) {
      await post(categories, {
        name: '오류',
        parentId: null,
        productType,
      }).expect(400);
    }
    const root = (
      await post(categories, {
        name: '테스트 기기',
        productType: 'DEVICE',
      }).expect(201)
    ).body.data;
    expect(root.productType).toBe('DEVICE');
    await post(categories, {
      name: '기기',
      parentId: root.id,
      productType: 'COSMETIC',
    }).expect(400);
    const child = (
      await post(categories, { name: '기기', parentId: root.id }).expect(201)
    ).body.data;
    const leaf = (
      await post(categories, { name: '세부 기기', parentId: child.id }).expect(
        201,
      )
    ).body.data;
    expect(child.productType).toBe('DEVICE');
    expect(leaf.productType).toBe('DEVICE');
    const { body } = await http().get(categories).set(auth).expect(200);
    expect(body.data).toContainEqual(leaf);
    await expect(
      db.query(
        "UPDATE product_categories SET product_type='UNKNOWN' WHERE id=$1",
        [leaf.id],
      ),
    ).rejects.toMatchObject({
      code: '23514',
      constraint: 'product_categories_type_check',
    });
  });

  it('디바이스 최하위 분류에 가격 미정인 기본 옵션 상품을 등록한다', async () => {
    const [mask] = await db.query(
      "SELECT id FROM product_categories WHERE name='LED 마스크' AND product_type='DEVICE'",
    );
    const { body } = await post(products, {
      ...input,
      categoryId: mask.id,
      name: '홈 LED',
      variants: [{}],
      images: [{ objectKey: 'products/led.webp' }],
    }).expect(201);
    expect(body.data.variants[0]).toMatchObject({
      name: '기본',
      isDefault: true,
      price: null,
    });
  });

  it('3단계 제한, 같은 부모의 이름 중복과 없는 부모를 검증한다', async () => {
    const create = (name: string, parentId?: string) =>
      post(categories, {
        name,
        parentId,
        productType: parentId ? undefined : 'COSMETIC',
      });
    const root = (await create('테스트').expect(201)).body.data;
    await create(' 테스트 ').expect(409);
    await create('없는 부모', randomUUID()).expect(404);
    const child = (await create('중분류', root.id).expect(201)).body.data;
    await create('중분류', root.id).expect(409);
    const leaf = (await create('소분류', child.id).expect(201)).body.data;
    expect(leaf.depth).toBe(3);
    await create('4단계', leaf.id).expect(409);
  });
  it('이미지 키를 발급하고 기본 옵션과 이미지, 상품을 저장한다', async () => {
    const {
      body: { data: upload },
    } = await post(products + '/image-upload-urls', {
      contentType: 'image/webp',
      contentLength: 123,
    }).expect(201);
    expect(upload.uploadUrl).toContain(upload.objectKey);
    const {
      body: { data },
    } = await post(products, {
      ...input,
      images: [{ objectKey: upload.objectKey }],
    }).expect(201);
    expect(data.variants[0]).toMatchObject({
      name: '기본',
      isDefault: true,
      price: 15000,
    });
    expect(
      await db.query(
        'select v.price, i.object_key from product_variants v join product_images i using(product_id) where v.product_id=$1',
        [data.id],
      ),
    ).toEqual([{ price: 15000, object_key: upload.objectKey }]);
    await post(products, input).expect(409);
    await post(categories, { name: '등록 불가', parentId: categoryId }).expect(
      409,
    );
    await http()
      .delete('/api/admin/brands/' + brandId)
      .set(auth)
      .expect(409);
  });
  it('필수 필드, 미업로드 이미지, 브랜드와 최하위 카테고리를 검증한다', async () => {
    for (const change of [
      { categoryId: undefined },
      { variants: undefined },
      { images: undefined },
      { variants: [] },
      { images: [] },
      { variants: [[]] },
      { images: [{ objectKey: 'products/missing.jpg' }] },
    ])
      await post(products, { ...input, ...change }).expect(400);
    await post(products, { ...input, categoryId: rootId }).expect(409);
    const missingCategory = await post(products, {
      ...input,
      categoryId: randomUUID(),
      brandId: randomUUID(),
    }).expect(404);
    expect(missingCategory.body.error.code).toBe('PRODUCT_CATEGORY_NOT_FOUND');
    const missingBrand = await post(products, {
      ...input,
      brandId: randomUUID(),
    }).expect(404);
    expect(missingBrand.body.error.code).toBe('BRAND_NOT_FOUND');
  });
  it('여러 옵션과 대표 이미지 순서를 유지하며 마지막 저장 실패 시 전체를 롤백한다', async () => {
    const multi = {
      ...input,
      name: '파운데이션',
      variants: [{ name: '21호' }, { name: '23호' }],
      images: [
        { objectKey: 'products/a.png' },
        { objectKey: 'products/b.png' },
      ],
    };
    const {
      body: { data },
    } = await post(products, multi).expect(201);
    expect(data.variants[1]).toMatchObject({
      name: '23호',
      isDefault: false,
      sortOrder: 1,
    });
    expect(data.images[0]).toMatchObject({
      objectKey: 'products/a.png',
      sortOrder: 0,
    });
    await db.query(
      "ALTER TABLE product_images ADD CONSTRAINT test_reject_image CHECK (object_key <> 'products/reject.png')",
    );
    await post(products, {
      ...multi,
      name: '롤백',
      images: [{ objectKey: 'products/reject.png' }],
    }).expect(500);
    expect(
      await db.query("SELECT id FROM products WHERE name = '롤백'"),
    ).toHaveLength(0);
  });
  it('같은 분류에 상품과 하위 카테고리가 동시에 생기지 않는다', async () => {
    const category = (
      await post(categories, {
        name: '동시 등록',
        productType: 'COSMETIC',
      }).expect(201)
    ).body.data;
    const results = await Promise.all([
      post(products, { ...input, name: '동시 상품', categoryId: category.id }),
      post(categories, { name: '동시 분류', parentId: category.id }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});
