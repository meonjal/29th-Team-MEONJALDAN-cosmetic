import { auditSql } from '../src/app/integrity';
import { measureCategories } from './category-load';
import { raceAtCategory } from './category-race';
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
  type Versioned = { id: string; version: string };
  const edit = (c: Versioned, fields: object) =>
    http()
      .patch(base + '/' + c.id)
      .set(auth)
      .send({ version: c.version, ...fields });
  const remove = (c: Versioned) =>
    http()
      .delete(base + '/' + c.id)
      .set(auth)
      .query({ version: c.version });
  const hide = async (c: Versioned) =>
    (await edit(c, { isActive: false }).expect(200)).body.data;
  it('세션, CSRF, 잘못된 ID와 버전, 추가 필드와 빈 수정을 거절한다', async () => {
    const row = await create(),
      path = base + '/' + row.id;
    await http()
      .patch(path)
      .set('X-CSRF-Protection', '1')
      .send({ version: row.version, isActive: false })
      .expect(401);
    await http()
      .delete(path)
      .set('Cookie', auth.Cookie)
      .query({ version: row.version })
      .expect(403);
    await http().delete(path).set(auth).expect(400);
    await http()
      .delete(path)
      .set(auth)
      .query({ version: [row.version, row.version] })
      .expect(400);
    await remove({ id: 'bad', version: row.version }).expect(400);
    await remove({ id: randomUUID(), version: row.version }).expect(404);
    for (const invalid of [
      {},
      { name: null },
      { name: 'a', version: 'bad' },
      { name: ' ' },
      { name: '\0' },
      { name: '가'.repeat(101) },
      { sortOrder: -1 },
      { sortOrder: 2147483648 },
      { sortOrder: 0.5 },
      { sortOrder: null },
      { sortOrder: '0' },
      { isActive: null },
      { isActive: 'false' },
      { parentId: randomUUID() },
      { productType: 'DEVICE' },
    ])
      await edit(row, invalid).expect(400);
    expect(await find(row.id)).toEqual(row);
  });
  it('이름과 순서 경계, 동점 정렬, 하위 묶음과 변경 없는 저장', async () => {
    const root = await create(),
      a = await create(root.id),
      b = await create(root.id),
      leaf = await create(a.id);
    const initial = await edit(a, { name: ' 가 ', sortOrder: 0 }).expect(200);
    const first = initial.body.data;
    expect(first.version).not.toBe(a.version);
    expect((await edit(first, { name: '가' }).expect(200)).body.data).toEqual(
      first,
    );
    expect((await edit(a, { sortOrder: 2 }).expect(409)).body.error.code).toBe(
      'CATEGORY_VERSION_CONFLICT',
    );
    const second = (
      await edit(b, { name: '힣'.repeat(100), sortOrder: 0 }).expect(200)
    ).body.data;
    const ids = (await list())
      .filter((r: { parentId: string }) => r.parentId === root.id)
      .map((r: Versioned) => r.id);
    expect(ids).toEqual([a.id, b.id].sort());
    await edit(first, { sortOrder: 2147483647 }).expect(200);
    const all = (await list()).map((r: Versioned) => r.id);
    expect(all.slice(all.indexOf(root.id), all.indexOf(root.id) + 4)).toEqual([
      root.id,
      b.id,
      a.id,
      leaf.id,
    ]);
    expect((await find(b.id)).version).toBe(second.version);
  });
  it('이름 충돌은 다른 변경도 롤백하고 다른 부모는 같은 이름을 허용한다', async () => {
    const root = await create(),
      a = await create(root.id),
      b = await create(root.id);
    await hide(a);
    expect(
      (
        await edit(b, {
          name: ' ' + a.name + ' ',
          isActive: false,
          sortOrder: 1,
        }).expect(409)
      ).body.error.code,
    ).toBe('CATEGORY_NAME_CONFLICT');
    expect(await find(b.id)).toEqual(b);
    await create(undefined, { name: a.name });
    await post({ name: root.name, productType: 'DEVICE' }).expect(409);
  });
  it('활성 분류와 비활성 자식 삭제를 구분하고 마지막 자식 제거 시 말단을 복구한다', async () => {
    const root = await create(),
      child = await create(root.id);
    expect((await remove(root).expect(409)).body.error.code).toBe(
      'CATEGORY_STILL_ACTIVE',
    );
    const parent = await hide(root);
    expect((await remove(child).expect(409)).body.error.code).toBe(
      'CATEGORY_STILL_ACTIVE',
    );
    const disabled = await hide(child);
    expect((await remove(parent).expect(409)).body.error.code).toBe(
      'CATEGORY_HAS_CHILDREN',
    );
    await remove(child).expect(409);
    expect((await remove(disabled).expect(204)).text).toBe('');
    await remove(disabled).expect(404);
    await edit(disabled, { name: '재시도' }).expect(404);
    expect(await find(root.id)).toMatchObject({
      isLeaf: true,
      isActive: false,
      version: parent.version,
    });
    await edit(parent, { isActive: true }).expect(200);
    const replacement = await create(root.id, { name: child.name });
    expect(replacement.id).not.toBe(child.id);
  });
  it.each(['DRAFT', 'ACTIVE', 'INACTIVE', 'DISCONTINUED'])(
    '%s 상품도 분류 삭제를 막는다',
    async (status) => {
      const root = await create();
      const p = (await product(root.id).expect(201)).body.data;
      await db.query('UPDATE products SET status=$1 WHERE id=$2', [
        status,
        p.id,
      ]);
      const c = await hide(root);
      expect((await remove(c).expect(409)).body.error.code).toBe(
        'CATEGORY_HAS_PRODUCTS',
      );
    },
  );
  it('같은 버전 편집과 복구·삭제 경합에서 한 건만 반영한다', async () => {
    const row = await create();
    const writes = await Promise.all(
      Array.from({ length: 10 }, (_, sortOrder) => edit(row, { sortOrder })),
    );
    expect(writes.filter((r) => r.status === 200)).toHaveLength(1);
    expect(
      writes.filter((r) => r.body.error?.code === 'CATEGORY_VERSION_CONFLICT'),
    ).toHaveLength(9);
    const hidden = await hide(await find(row.id));
    const [restore, deleted] = await Promise.all([
      edit(hidden, { isActive: true }),
      remove(hidden),
    ]);
    expect([
      [200, 409],
      [404, 204],
    ]).toContainEqual([restore.status, deleted.status]);
    const root = await create(),
      a = await create(root.id),
      b = await create(root.id);
    const names = await Promise.all([
      edit(a, { name: '공통' }),
      edit(b, { name: '공통' }),
    ]);
    expect(names.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('상위가 유실된 분류를 공개하거나 변경하지 않는다', async () => {
    const c = await create();
    await db.query(
      'UPDATE product_categories SET parent_id=gen_random_uuid() WHERE id=$1',
      [c.id],
    );
    try {
      expect(await find(c.id)).toBeUndefined();
      expect(
        (await edit(c, { name: '새 이름' }).expect(409)).body.error.code,
      ).toBe('CATEGORY_PATH_INVALID');
      await product(c.id).expect(409);
    } finally {
      await db.query(
        'UPDATE product_categories SET parent_id=NULL WHERE id=$1',
        [c.id],
      );
    }
  });
  it.each(['상품 등록', '분류 추가', '상품 이동'])(
    '상위 숨김과 %s의 양쪽 잠금 순서를 검증한다',
    async (kind) => {
      for (const hideFirst of [true, false]) {
        const root = await create(),
          child = await create(root.id);
        const hideRequest = edit(root, { isActive: false });
        const destination = child.id;
        const move = async () => {
          const source = await create();
          const {
            body: { data: p },
          } = await product(source.id).expect(201);
          const [{ version }] = await db.query(
            'SELECT version FROM products WHERE id=$1',
            [p.id],
          );
          return {
            request: http()
              .patch('/api/products/' + p.id)
              .set(auth)
              .send({ version, categoryId: destination }),
          };
        };
        const action =
          kind === '상품 등록'
            ? product(destination)
            : kind === '분류 추가'
              ? post({ name: randomUUID(), parentId: destination })
              : (await move()).request;
        const pair = await raceAtCategory(
          app.get(Database),
          root.id,
          hideFirst ? hideRequest : action,
          hideFirst ? action : hideRequest,
        );
        expect(pair[hideFirst ? 0 : 1].status).toBe(200);
        expect(pair[hideFirst ? 1 : 0].status).toBe(
          hideFirst ? 409 : kind === '상품 이동' ? 200 : 201,
        );
        const latest = await find(child.id);
        expect(latest.isEffectivelyActive).toBe(false);
        expect(latest.hasProducts).toBe(!hideFirst && kind !== '분류 추가');
        expect(latest.isLeaf).toBe(hideFirst || kind !== '분류 추가');
      }
    },
    30000,
  );
  it('비활성 분류 삭제와 신규 연결 시도가 겹쳐도 참조가 남지 않는다', async () => {
    for (const deletingFirst of [true, false]) {
      const c = await hide(await create());
      const target = product(c.id),
        del = remove(c);
      const results = await raceAtCategory(
        app.get(Database),
        c.id,
        deletingFirst ? del : target,
        deletingFirst ? target : del,
      );
      expect(results.map((r) => r.status)).toEqual(
        deletingFirst ? [204, 404] : [409, 204],
      );
    }
    const errors = (await db.query(auditSql)).filter(
      (r) => Number(r.violations) > 0,
    );
    expect(errors).toEqual([]);
    expect(
      await db.query(
        'SELECT FROM products p JOIN product_categories child ON child.parent_id=p.category_id',
      ),
    ).toEqual([]);
  });
  if (process.env.CATEGORY_LOAD === '1')
    it(
      '분류 1만 건과 상품 10만 건의 트리 조회와 노출 전환, 삭제 거부',
      () => measureCategories(app, auth),
      240000,
    );
});
