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
  } finally {
    client.release();
  }
}
