import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { auditSql } from '../src/app/integrity';

export async function measureCategories(
  app: INestApplication,
  auth: Record<string, string>,
) {
  const pool = app.get(Database).client.$client;
  const client = await pool.connect();
  const base = '/api/product-categories';
  const http = () => request(app.getHttpServer());
  const list = async () =>
    (await http().get(base).set(auth).expect(200)).body.data;
  const initial = (await list()).length;
  try {
    await client.query(`
 CREATE TEMP TABLE sample_categories AS SELECT n,gen_random_uuid() id FROM generate_series(1,10000)n;
 INSERT INTO product_categories(id,parent_id,name,product_type,sort_order)
 SELECT c.id,p.id,'부하분류'||c.n,'COSMETIC',c.n FROM sample_categories c LEFT JOIN sample_categories p ON p.n=CASE WHEN c.n=1 THEN NULL WHEN c.n<=100 THEN 1 ELSE 2+c.n%99 END;
 CREATE TEMP TABLE sample_goods AS SELECT n,gen_random_uuid() id FROM generate_series(1,100000)n;
 INSERT INTO products(id,brand_id,category_id,name,status)
 SELECT g.id,'4d40a9fa-8833-4f30-ba31-000000000001',c.id,'부하상품'||g.n,'ACTIVE' FROM sample_goods g JOIN sample_categories c ON c.n=101+g.n%9900;
 INSERT INTO product_variants(id,product_id,name,is_default,sort_order) SELECT gen_random_uuid(),id,'기본',true,0 FROM sample_goods;
 INSERT INTO product_images(id,product_id,object_key,sort_order) SELECT gen_random_uuid(),id,'products/'||n||'.jpg',0 FROM sample_goods;
 ANALYZE products;ANALYZE product_categories;`);
    const {
      rows: [root, leaf],
    } = await client.query(
      'SELECT id,version FROM product_categories JOIN sample_categories USING(id) WHERE n IN (1,101) ORDER BY n',
    );
    const toggle = async (
      row: { id: string; version: string },
      isActive: boolean,
    ) => {
      const result = await http()
        .patch(base + '/' + row.id)
        .set(auth)
        .send({ version: row.version, isActive })
        .expect(200);
      row.version = result.body.data.version;
    };
    await toggle(leaf, false);
    await client.query(
      'CREATE TEMP TABLE before_hide AS SELECT id,xmin AS revision FROM product_categories',
    );
    const samples = {
      list: [] as number[],
      hide: [] as number[],
      restore: [] as number[],
      reject: [] as number[],
    };
    for (let i = 0; i <= 20; i++) {
      const start = performance.now();
      const rows = await list();
      const loaded = performance.now();
      expect(rows).toHaveLength(initial + 10000);
      const before = performance.now();
      await toggle(root, false);
      const hidden = performance.now();
      if (i === 0) {
        expect(
          (
            await client.query(
              'SELECT id FROM product_categories c JOIN before_hide b USING(id) WHERE c.xmin<>b.revision',
            )
          ).rows,
        ).toEqual([{ id: root.id }]);
      }
      const restoring = performance.now();
      await toggle(root, true);
      const restored = performance.now();
      const rejection = await http()
        .delete(base + '/' + leaf.id)
        .query({ version: leaf.version })
        .set(auth)
        .expect(409);
      const rejected = performance.now();
      expect(rejection.body.error.code).toBe('CATEGORY_HAS_PRODUCTS');
      if (i > 0) {
        samples.list.push(loaded - start);
        samples.hide.push(hidden - before);
        samples.restore.push(restored - restoring);
        samples.reject.push(rejected - restored);
      }
    }
    for (const [name, times] of Object.entries(samples)) {
      times.sort((a, b) => a - b);
      console.log('category ms', name, 'p50', times[9], 'p95', times[18]);
    }
    for (const [sql, params] of [
      [
        'SELECT id,version,parent_id,name,product_type,sort_order,is_active,EXISTS(SELECT FROM products p WHERE p.category_id=product_categories.id) FROM product_categories ORDER BY sort_order,id',
        [],
      ],
      [
        'SELECT EXISTS(SELECT FROM product_categories WHERE parent_id=$1),EXISTS(SELECT FROM products WHERE category_id=$1)',
        [leaf.id],
      ],
      ['SELECT id FROM product_categories WHERE id=$1 FOR UPDATE', [root.id]],
    ] as const) {
      const plan = await client.query('EXPLAIN (ANALYZE,BUFFERS) ' + sql, [
        ...params,
      ]);
      console.log(plan.rows.map((row) => row['QUERY PLAN']).join('\n'));
    }
    await client.query('BEGIN');
    const {
      rows: [{ pid }],
    } = await client.query('SELECT pg_backend_pid() pid');
    await client.query(
      'SELECT id FROM product_categories WHERE id=$1 FOR UPDATE',
      [root.id],
    );
    const pending = toggle(root, false);
    try {
      const start = performance.now();
      while (
        !(
          await pool.query(
            'SELECT FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',
            [pid],
          )
        ).rowCount
      ) {
        if (performance.now() - start > 3000) throw Error('잠금 대기 없음');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      const blocked = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 100));
      await client.query('COMMIT');
      const unlocked = performance.now();
      await pending;
      console.log(
        'category lock ms',
        unlocked - blocked,
        'after release ms',
        performance.now() - unlocked,
      );
    } finally {
      await client.query('ROLLBACK');
      await pending;
    }
    await toggle(root, true);
    expect(
      (await client.query(auditSql)).rows.filter(
        (r) => Number(r.violations) > 0,
      ),
    ).toEqual([]);
  } finally {
    client.release();
  }
}
