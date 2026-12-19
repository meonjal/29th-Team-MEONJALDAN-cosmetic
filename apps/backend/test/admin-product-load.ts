import { PgDialect } from 'drizzle-orm/pg-core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { adminProductsSql } from '../src/product/infra-persistence/query/admin-product-query.adapter';
import {
  adminProductScope,
  encodeCatalogCursor,
} from '../src/product/presentation/catalog-cursor';
import type { AdminProductFilters } from '../src/product/application';

export async function measureAdminProducts(
  app: INestApplication,
  cookie: string,
) {
  const client = await app.get(Database).client.$client.connect();
  try {
    await client.query(`
 CREATE TEMP TABLE sample_brands AS SELECT n,gen_random_uuid() id FROM generate_series(1,100)n;
 INSERT INTO brands(id,name,sort_order) SELECT id,'부하'||n,n FROM sample_brands;
 CREATE TEMP TABLE sample_products AS SELECT n,gen_random_uuid() id FROM generate_series(1,100000)n;
 INSERT INTO products(id,brand_id,category_id,status,name,created_at)
 SELECT g.id,b.id,CASE WHEN g.n%2=0 THEN 'a180a1ac-7554-4e0f-ae3a-000000000086' ELSE 'a180a1ac-7554-4e0f-ae3a-000000000005' END::uuid,
 (ARRAY['DRAFT','ACTIVE','INACTIVE','DISCONTINUED'])[1+g.n%4],
 (CASE WHEN g.n%1000=0 THEN '한정판' ELSE '크림' END)||g.n,now()-g.n*interval '1 microsecond'
 FROM sample_products g JOIN sample_brands b ON b.n=g.n%100+1;
 INSERT INTO product_variants(id,product_id,name,is_default,sort_order) SELECT gen_random_uuid(),id,'기본',true,0 FROM sample_products;
 INSERT INTO product_images(id,product_id,object_key,sort_order) SELECT gen_random_uuid(),id,'products/'||n||'.jpg',0 FROM sample_products;
 ANALYZE products; ANALYZE product_variants; ANALYZE product_images;`);
    const brandId = (
      await client.query('SELECT id FROM sample_brands WHERE n=1')
    ).rows[0].id;
    const deep = (
      await client.query(
        `SELECT id,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at FROM products WHERE id=(SELECT id FROM sample_products WHERE n=70000)`,
      )
    ).rows[0];
    const cases: [string, Partial<AdminProductFilters>][] = [
      ['all', {}],
      ['brand', { brandId }],
      ['status', { status: 'DRAFT' }],
      ['category', { categoryId: 'a180a1ac-7554-4e0f-ae3a-000000000001' }],
      ['common', { query: '크림' }],
      ['search', { query: '한정판' }],
      ['empty', { query: '결과없음' }],
    ];
    for (const [label, filters] of cases)
      for (const after of [undefined, deep]) {
        const input = { query: '', ...filters, limit: 20, after };
        const { sql, params } = new PgDialect().sqlToQuery(
          adminProductsSql(input),
        );
        const plan = (
          await client.query('EXPLAIN (ANALYZE,BUFFERS) ' + sql, params)
        ).rows.map((r) => String(r['QUERY PLAN']));
        const times: number[] = [];
        const cursor = after
          ? encodeCatalogCursor(adminProductScope(input), after)
          : undefined;
        for (let i = 0; i < 21; i++) {
          const start = performance.now();
          const { body } = await request(app.getHttpServer())
            .get('/api/products')
            .query({ ...filters, cursor })
            .set('Cookie', cookie)
            .expect(200);
          if (i) times.push(performance.now() - start);
          expect(body.data).toHaveLength(label === 'empty' ? 0 : 20);
        }
        times.sort((a, b) => a - b);
        console.log(
          'ADMIN_PRODUCT_PLAN',
          label,
          after ? 'deep' : 'first',
          times[18].toFixed(1),
          plan.find((x) => x.includes('Buffers:')),
          plan
            .filter((x) => /Scan .*products p|Execution Time/.test(x))
            .join(' '),
        );
      }
    const {
      rows: [{ id }],
    } = await client.query('SELECT id FROM sample_products WHERE n=50001');
    await measureEdits(app, cookie, id);
  } finally {
    client.release();
  }
}

// 같은 10만 건 데이터에서 HTTP 요청부터 커밋 응답까지 측정한다.
async function measureEdits(app: INestApplication, cookie: string, id: string) {
  const route = '/api/products/' + id;
  const http = () => request(app.getHttpServer());
  const read = async () =>
    (await http().get(route).set('Cookie', cookie).expect(200)).body
      .data as import('../src/product/application').AdminProductDetail;
  const write = (version: string, fields: object) =>
    http()
      .patch(route)
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .send({ version, ...fields });
  let current = await read();
  const base = current.variants[0];
  await write(current.version, {
    variants: [
      {
        id: base.id,
        name: base.name,
        isDefault: true,
        isActive: false,
        price: null,
      },
      ...Array.from({ length: 499 }, (_, n) => ({
        name: String(n).padStart(100, '색'),
        isActive: true,
        isDefault: false,
        price: n,
      })),
    ],
    images: Array.from({ length: 20 }, (_, i) => ({
      objectKey: 'products/perf' + i + '.jpg',
    })),
  }).expect(200);
  current = await read();
  expect(current.variants).toHaveLength(500);
  expect(current.images).toHaveLength(20);
  let version = current.version;
  for (const mode of ['name', 'full']) {
    const ms: number[] = [];
    for (let i = 0; i < 21; i++) {
      const payload =
        mode === 'name'
          ? { name: '편집 성능' + i }
          : {
              variants: current.variants.map(
                ({ id, name, isDefault, isActive }, idx) => ({
                  id,
                  name,
                  isDefault,
                  isActive,
                  price: idx + i,
                }),
              ),
              images: current.images.map((_, idx) => ({
                id: current.images[(idx + i + 1) % 20].id,
              })),
            };
      const start = performance.now();
      const result = await write(version, payload).expect(200);
      if (i) ms.push(performance.now() - start);
      expect(result.body.data.version).not.toBe(version);
      version = result.body.data.version;
    }
    ms.sort((a, b) => a - b);
    console.log(
      'PRODUCT_EDIT_MS',
      mode,
      JSON.stringify({ p50: ms[9], p95: ms[18], max: ms[19] }),
    );
  }
  expect((await read()).variants[499].price).toBe(519);
  // 대기 중인 편집의 잠금과 해제 후의 응답을 별도로 측정한다.
  const blocker = await app.get(Database).client.$client.connect();
  try {
    await blocker.query('BEGIN');
    const {
      rows: [{ pid }],
    } = await blocker.query('SELECT pg_backend_pid() AS pid');
    await blocker.query('SELECT id FROM products WHERE id=$1 FOR UPDATE', [id]);
    const start = performance.now();
    const edit = write(version, { description: '경합 확인' }).then(
      (response) => response,
    );
    let waiting = false;
    for (let n = 0; n < 100; n++) {
      await blocker.query('SELECT pg_stat_clear_snapshot()');
      if (
        (
          await blocker.query(
            'SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',
            [pid],
          )
        ).rowCount
      ) {
        waiting = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(waiting).toBe(true);
    const locked = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await blocker.query('COMMIT');
    const released = performance.now();
    const result = await edit;
    expect(result.status).toBe(200);
    version = result.body.data.version;
    console.log(
      'PRODUCT_LOCK_MS',
      JSON.stringify({
        beforeWait: locked - start,
        forcedWait: released - locked,
        afterRelease: performance.now() - released,
      }),
    );
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
  }
  const concurrent = await Promise.all(
    Array.from({ length: 10 }, (_, i) => write(version, { name: '경합' + i })),
  );
  expect(concurrent.filter((r) => r.status === 200)).toHaveLength(1);
  expect(
    concurrent.filter(
      (r) =>
        r.status === 409 && r.body.error.code === 'PRODUCT_VERSION_CONFLICT',
    ),
  ).toHaveLength(9);
}
