import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { adminFixture } from './admin-fixture';
import { postgresEnv, testDatabase } from './test-database';
import { Database } from '../src/app/persistence.module';
import { createModuleApp } from '../src/app/http-app';
import { AdminApiModule } from '../src/app/admin-api.module';
import { ObjectStoragePort } from '../src/storage/application';

describe('관리자 상품 분류 관리', () => {
  const env = process.env;
  let pg: StartedPostgreSqlContainer,
    app: INestApplication,
    db: ReturnType<typeof testDatabase>,
    auth: Awaited<ReturnType<typeof adminFixture>>['headers'];
  const base = '/api/product-categories';
  const http = () => request(app.getHttpServer());
  const post = (data: object) => http().post(base).set(auth).send(data);
  const create = async (parentId?: string, extra: object = {}) =>
    (
      await post({
        name: randomUUID(),
        productType: 'COSMETIC',
        parentId,
        ...extra,
      }).expect(201)
    ).body.data;
  const product = (categoryId: string) =>
    http()
      .post('/api/products')
      .set(auth)
      .send({
        categoryId,
        name: randomUUID(),
        brandId: '4d40a9fa-8833-4f30-ba31-000000000001',
        variants: [{}],
        images: [{ objectKey: 'products/item.jpg' }],
      });
  const list = async () =>
    (await http().get(base).set(auth).expect(200)).body.data;
  const find = async (id: string) =>
    (await list()).find((c: { id: string }) => c.id === id);
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(pg) };
    app = await createModuleApp(AdminApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    auth = (await adminFixture(app)).headers;
    jest.spyOn(app.get(ObjectStoragePort), 'exists').mockResolvedValue(true);
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await pg?.stop();
  }, 30000);
  it('상위만 숨겨도 상품과 하위 분류 등록을 거절한다', async () => {
    const root = await create(),
      parent = await create(root.id),
      leaf = await create(parent.id),
      empty = await create(root.id);
    await db.query(
      'UPDATE product_categories SET is_active=false WHERE id=$1',
      [root.id],
    );
    await product(leaf.id).expect(409);
    await post({ name: '차단', parentId: empty.id }).expect(409);
    expect(await find(leaf.id)).toMatchObject({
      isActive: true,
      isEffectivelyActive: false,
      isLeaf: true,
      hasProducts: false,
      version: leaf.version,
    });
    expect(await find(parent.id)).toMatchObject({
      isActive: true,
      isEffectivelyActive: false,
      isLeaf: false,
    });
  });
  it('등록 시 개별 버전을 발급하고 모든 상태의 직접 참조를 표시한다', async () => {
    const items = await list();
    expect(new Set(items.map((r: { version: string }) => r.version)).size).toBe(
      items.length,
    );
    const root = await create(),
      leaf = await create(root.id);
    expect(leaf).toMatchObject({
      version: expect.any(String),
      isEffectivelyActive: true,
      hasProducts: false,
    });
    const {
      body: { data },
    } = await product(leaf.id).expect(201);
    await db.query("UPDATE products SET status='DISCONTINUED' WHERE id=$1", [
      data.id,
    ]);
    expect(await find(leaf.id)).toMatchObject({
      hasProducts: true,
      version: leaf.version,
    });
    expect(await find(root.id)).toMatchObject({
      hasProducts: false,
      isLeaf: false,
      version: root.version,
    });
    await post({ parentId: leaf.id, name: '하위' }).expect(409);
  });
});
