import { PgDialect } from 'drizzle-orm/pg-core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import {
  catalogProductsSql,
  catalogVariantsSql,
} from '../src/product/infra-persistence/query/product-catalog-query.adapter';
import {
  encodeCatalogCursor,
  searchScope,
  variantScope,
} from '../src/product/presentation/catalog-cursor';
import type { ProductSearch } from '../src/product/application';

export async function measureCatalog(
  app: INestApplication,
  cookie: string,
  sign: jest.SpyInstance,
) {
  const database = app.get(Database);
  const pool = database.client.$client;
  const client = await pool.connect();
  const dialect = new PgDialect();
  const path = '/api/catalog/products';
  const date = `to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  const calls: Array<() => Promise<number>> = [];
  let noMatch: (() => Promise<number>) | undefined;
  function report(label: string, ms: number[]) {
    ms.sort((a, b) => a - b);
    console.log(
      'CATALOG_MS',
      label,
      ms.length,
      JSON.stringify({
        p50: ms[Math.ceil(ms.length * 0.5) - 1],
        p95: ms[Math.ceil(ms.length * 0.95) - 1],
        max: ms[ms.length - 1],
      }),
    );
  }
  try {
    await client.query(`SET LOCAL statement_timeout=0;
 CREATE TEMP TABLE labels AS SELECT n,gen_random_uuid() id FROM generate_series(1,100)n;
 INSERT INTO brands(id,name,sort_order) SELECT id,'샘플'||n,n FROM labels;
 CREATE TEMP TABLE goods AS SELECT n,gen_random_uuid() id FROM generate_series(1,100000)n;
 INSERT INTO products(id,brand_id,category_id,name,created_at)
 SELECT g.id,b.id,CASE WHEN g.n%2=0 THEN 'a180a1ac-7554-4e0f-ae3a-000000000086' ELSE 'a180a1ac-7554-4e0f-ae3a-000000000005' END::uuid,
 (CASE WHEN g.n%1000=0 THEN '한정판' WHEN g.n%2=0 THEN '미용 기기' ELSE '보습 크림' END)||g.n,now()-g.n*interval '1 microsecond'
 FROM goods g JOIN labels b ON b.n=(g.n%100)+1;
 INSERT INTO product_variants(id,product_id,name,is_default,sort_order)
 SELECT gen_random_uuid(),g.id,'옵션'||s,false,s FROM goods g
 CROSS JOIN LATERAL generate_series(1,CASE WHEN g.n=1 THEN 500 WHEN g.n<=496 THEN 4 ELSE 5 END)s;
 INSERT INTO product_images(id,product_id,object_key,sort_order)
 SELECT gen_random_uuid(),g.id,'products/'||g.n||'-'||s||'.jpg',s FROM goods g CROSS JOIN generate_series(1,2)s;
 ANALYZE;`);
    const { brand, product } = (
      await client.query(
        'SELECT (SELECT id FROM labels WHERE n=1) brand,(SELECT id FROM goods WHERE n=1) product',
      )
    ).rows[0];
    const cases: [string, Partial<ProductSearch>, number][] = [
      ['all', {}, 20],
      ['brand', { brandId: brand }, 20],
      ['category', { categoryId: 'a180a1ac-7554-4e0f-ae3a-000000000084' }, 20],
      ['one', { query: '크' }, 20],
      ['common', { query: '크림' }, 20],
      ['rare', { query: '한정판' }, 20],
      ['none', { query: '없는상품' }, 0],
    ];
    async function run(
      label: string,
      url: string,
      params: object,
      length: number,
      statement: ReturnType<typeof catalogProductsSql>,
    ) {
      const query = dialect.sqlToQuery(statement);
      const rows = (
        await client.query(
          'EXPLAIN (ANALYZE,BUFFERS) ' + query.sql,
          query.params,
        )
      ).rows.map((r) => r['QUERY PLAN'] as string);
      console.log(
        'CATALOG_PLAN',
        label,
        rows
          .filter((s) =>
            /Scan .*products |Scan .*product_variants |Execution Time/.test(s),
          )
          .join(' ')
          .slice(0, 540),
      );
      const measure = async () => {
        const start = performance.now();
        const { body } = await request(app.getHttpServer())
          .get(url)
          .query(params)
          .set('Cookie', cookie)
          .expect(200);
        const elapsed = performance.now() - start;
        expect(body.data).toHaveLength(length);
        expect(new Set(body.data.map((r: { id: string }) => r.id)).size).toBe(
          length,
        );
        if (label === 'last' || label === 'variants' || length === 0)
          expect(body.pagination.nextCursor).toBeNull();
        return elapsed;
      };
      calls.push(measure);
      if (label === 'none') noMatch = measure;
      sign.mockClear();
      const spy = jest.spyOn(database.client, 'execute');
      try {
        await measure();
        expect(spy).toHaveBeenCalledTimes(1);
        expect(sign).toHaveBeenCalledTimes(label === 'variants' ? 0 : length);
      } finally {
        spy.mockRestore();
      }
      const times = [];
      for (let i = 0; i < 20; i++) times.push(await measure());
      report(label, times);
    }
    for (const [label, filters, length] of cases) {
      const input = { query: '', limit: 20, ...filters };
      await run(label, path, filters, length, catalogProductsSql(input));
    }
    for (const [label, n] of [
      ['middle', 50000],
      ['last', 99980],
    ] as const) {
      const after = (
        await client.query(
          `SELECT id,${date} AS at FROM products WHERE id=(SELECT id FROM goods WHERE n=$1)`,
          [n],
        )
      ).rows[0];
      const input = { query: '', after, limit: 20 };
      await run(
        label,
        path,
        { cursor: encodeCatalogCursor(searchScope(input), after) },
        20,
        catalogProductsSql(input),
      );
    }
    const after = (
      await client.query(
        'SELECT id,sort_order AS "sortOrder" FROM product_variants WHERE product_id=$1 AND sort_order=480',
        [product],
      )
    ).rows[0];
    await run(
      'variants',
      path + '/' + product + '/variants',
      { cursor: encodeCatalogCursor(variantScope(product), after) },
      20,
      catalogVariantsSql({ productId: product, limit: 20, after }),
    );
  } finally {
    client.release();
  }
  report(
    'concurrent',
    await Promise.all(
      Array.from({ length: 30 }, (_, i) => calls[i % calls.length]()),
    ),
  );
  if (!noMatch) throw new Error('빈 검색 측정 누락');
  report(
    'concurrent-empty',
    await Promise.all(Array.from({ length: 30 }, noMatch)),
  );
}
