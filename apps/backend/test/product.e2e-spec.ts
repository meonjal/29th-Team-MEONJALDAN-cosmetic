import { measureAdminProducts } from './admin-product-load';
import { AdminAuthUseCase } from '../src/admin-auth/application';
import { adminFixture, loginAdminFixture } from './admin-fixture';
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
import {
  ObjectStoragePort,
  StorageUnavailable,
} from '../src/storage/application';

describe('관리자 상품 카탈로그', () => {
  const env = process.env;
  let auth: Awaited<ReturnType<typeof adminFixture>>['headers'];

  const categories = '/api/product-categories',
    products = '/api/products';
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
      .delete('/api/brands/' + brandId)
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
  const list = (params: object) => http().get(products).set(auth).query(params);
  const detail = (id: string) =>
    http()
      .get(products + '/' + id)
      .set(auth);
  it('관리자 인증, 잘못된 검색 조건과 없는 상품을 구별한다', async () => {
    await http().get(products).expect(401);
    await http()
      .get(products + '/' + randomUUID())
      .expect(401);
    for (const params of [
      { limit: 0 },
      { limit: 51 },
      { query: '가'.repeat(201) },
      { query: '\0' },
      { query: ['a', 'b'] },
      { status: 'ALL' },
      { productId: 'x' },
      { unsupported: 1 },
      { cursor: 'bad' },
    ])
      await list(params).expect(400);
    await list({ limit: 50, query: '가'.repeat(200) }).expect(200);
    const productId = randomUUID();
    expect((await list({ productId }).expect(200)).body.data).toEqual([]);
    await detail(productId).expect(404);
    await detail('bad').expect(400);
  });
  it('복합 조건으로 같은 시각의 상품을 읽고 기준 행 변경 후에도 이어 본다', async () => {
    const ids: string[] = [];
    for (const name of ['Tint%_A', 'Tint%_B', 'TintXXX']) {
      ids.push(
        (await post(products, { ...input, name }).expect(201)).body.data.id,
      );
    }
    await db.query(
      "UPDATE products SET created_at='2025-10-10 00:00:00.123456Z' WHERE id=any($1::uuid[])",
      [ids],
    );
    const filters = {
      brandId,
      categoryId: rootId,
      status: 'ACTIVE',
      query: ' tint%_ ',
    };
    const first = await list({ ...filters, limit: 1 }).expect(200);
    const cursor = first.body.pagination.nextCursor;
    const [a, b] = ids.slice(0, 2).sort().reverse();
    expect(first.body.data).toMatchObject([{ id: a, variantCount: 1 }]);
    expect(first.body.data[0]).not.toHaveProperty('images');
    await list({ ...filters, status: 'DRAFT', cursor }).expect(400);
    await post(products, { ...input, name: 'Tint%_신규' }).expect(201);
    await db.query("UPDATE products SET status='DISCONTINUED' WHERE id=$1", [
      a,
    ]);
    const next = await list({ ...filters, cursor }).expect(200);
    expect(next.body.data).toMatchObject([{ id: b }]);
    expect(next.body.pagination.nextCursor).toBeNull();
    expect(
      (await list({ productId: a, status: 'DISCONTINUED' })).body.data,
    ).toMatchObject([{ id: a }]);
  });
  it('이름의 역슬래시와 느낌표를 문자 그대로 취급하고 브랜드 조건을 구분한다', async () => {
    const name = '크림!\\%_A';
    const other = randomUUID();
    await db.query(
      "INSERT INTO brands(id,name,sort_order) VALUES($1,'새브랜드',1)",
      [other],
    );
    for (const id of [brandId, other])
      await post(products, { ...input, name, brandId: id }).expect(201);
    const result = await list({ query: name }).expect(200);
    expect(result.body.data).toHaveLength(2);
    expect(
      (await list({ query: name, brandId: other })).body.data,
    ).toMatchObject([{ brandId: other }]);
    expect((await list({ query: '새브랜드' })).body.data).toEqual([]);
  });
  it('비활성 경로와 옵션까지 읽고 누락된 참조도 진단한다', async () => {
    const {
      body: {
        data: { id },
      },
    } = await post(products, {
      ...input,
      name: '숨은 상품',
      variants: [{ name: '첫째', price: 0 }, { name: '둘째' }],
    }).expect(201);
    const original = await detail(id).expect(200);
    const [{ version }] = await db.query(
      'SELECT version FROM products WHERE id=$1',
      [id],
    );
    expect(version).toMatch(/^[0-9a-f-]{36}$/);
    expect(original.body.data.version).toBe(version);
    expect((await detail(id)).body.data.version).toBe(version);
    expect((await list({ productId: id })).body.data[0]).not.toHaveProperty(
      'version',
    );
    expect(original.headers['cache-control']).toBe('private, no-store');
    expect(original.body.data).toMatchObject({
      isSelectable: true,
      selectionBlockReasons: [],
      variants: [{ price: 0 }, { price: null }],
    });
    expect(original.body.data.images[0]).not.toHaveProperty('key');
    await db.query(
      'UPDATE product_variants SET is_active=false WHERE product_id=$1',
      [id],
    );
    await db.query(
      'UPDATE product_categories SET is_active=false WHERE id=$1',
      [rootId],
    );
    try {
      expect(
        (await list({ productId: id, categoryId: rootId, status: 'ACTIVE' }))
          .body.data,
      ).toMatchObject([{ id, activeVariantCount: 0 }]);
      expect((await detail(id)).body.data).toMatchObject({
        isSelectable: false,
        selectionBlockReasons: ['CATEGORY_INACTIVE', 'NO_ACTIVE_VARIANT'],
      });
    } finally {
      await db.query(
        'UPDATE product_categories SET is_active=true WHERE id=$1',
        [rootId],
      );
    }
    await db.query(
      "UPDATE products SET brand_id=gen_random_uuid(),category_id=gen_random_uuid(),status='DRAFT' WHERE id=$1",
      [id],
    );
    expect((await detail(id)).body.data).toMatchObject({
      brandName: null,
      categoryPath: [],
      productType: null,
      selectionBlockReasons: [
        'PRODUCT_NOT_ACTIVE',
        'BRAND_MISSING',
        'CATEGORY_PATH_INVALID',
        'NO_ACTIVE_VARIANT',
      ],
    });
  });

  it('임시 비밀번호 변경 전에는 조회하지 못한다', async () => {
    const loginId = randomUUID().replaceAll('-', '').slice(0, 20);
    const { temporaryPassword } = await app
      .get(AdminAuthUseCase)
      .create(null, loginId, '조회 관리자');
    const headers = await loginAdminFixture(app, loginId, temporaryPassword);
    await http().get(products).set(headers).expect(403);
  });
  it('최대 옵션 및 사진을 순서대로 읽고 서명 장애는 503으로 구분한다', async () => {
    const {
      body: {
        data: { id },
      },
    } = await post(products, {
      ...input,
      name: '대량 옵션',
      variants: Array.from({ length: 500 }, (_, i) => ({ name: '색상' + i })),
      images: Array.from({ length: 20 }, (_, i) => ({
        objectKey: 'products/test' + i + '.jpg',
      })),
    }).expect(201);
    const signer = jest.spyOn(app.get(ObjectStoragePort), 'presignGet');
    try {
      signer.mockRejectedValueOnce(new StorageUnavailable());
      await list({ productId: id }).expect(503);
      const {
        body: { data },
      } = await detail(id).expect(200);
      expect(data.images).toHaveLength(20);
      expect(data.coverImageUrl).toBe(data.images[0].url);
      expect(data.variants).toHaveLength(500);
      expect(data.variants[499].name).toBe('색상499');
      expect((await list({ productId: id })).body.data).toMatchObject([
        { variantCount: 500 },
      ]);
    } finally {
      signer.mockRestore();
    }
  });
  it('옵션을 일괄 변경하는 동안 상세의 집계와 배열은 같은 시점을 읽는다', async () => {
    const {
      body: {
        data: { id },
      },
    } = await post(products, {
      ...input,
      name: '동시 옵션',
      variants: [{ name: 'a' }, { name: 'b' }],
    }).expect(201);
    await Promise.all([
      ...Array.from({ length: 10 }, async () => {
        const {
          body: { data },
        } = await detail(id).expect(200);
        expect(data.activeVariantCount).toBe(
          data.variants.filter((v: { isActive: boolean }) => v.isActive).length,
        );
        expect(data.isSelectable).toBe(data.activeVariantCount > 0);
      }),
      (async () => {
        for (let i = 0; i < 10; i++)
          await db.query(
            'UPDATE product_variants SET is_active=NOT is_active WHERE product_id=$1',
            [id],
          );
      })(),
    ]);
  });
  if (process.env.ADMIN_PRODUCT_LOAD === '1')
    it(
      '관리자 상품 10만 건 조회 계획과 응답 시간',
      () => measureAdminProducts(app, auth.Cookie),
      240000,
    );
});
