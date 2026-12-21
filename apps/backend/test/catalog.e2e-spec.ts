import { raceAtCategory } from './category-race';
import { measureCatalog } from './catalog-load';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { createModuleApp } from '../src/app/http-app';
import { AdminApiModule } from '../src/app/admin-api.module';
import { UserApiModule } from '../src/app/user-api.module';
import {
  ObjectStoragePort,
  StorageUnavailable,
} from '../src/storage/application';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import { adminFixture } from './admin-fixture';
import { postgresEnv, testDatabase } from './test-database';

describe('회원 상품 탐색', () => {
  const env = process.env,
    userId = randomUUID(),
    brandId = randomUUID(),
    second = randomUUID();
  const categories = '/api/catalog/product-categories',
    products = '/api/catalog/products';
  const root = 'a180a1ac-7554-4e0f-ae3a-000000000084',
    leaf = 'a180a1ac-7554-4e0f-ae3a-000000000086';
  let pg: StartedPostgreSqlContainer,
    app: INestApplication,
    admin: INestApplication,
    db: ReturnType<typeof testDatabase>,
    adminHeaders: Awaited<ReturnType<typeof adminFixture>>['headers'],
    cookie: string,
    topic: string;
  let sign: jest.SpyInstance;
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = {
      ...env,
      ...postgresEnv(pg),
      STORAGE_PROVIDER: 's3',
      S3_BUCKET: 'test-media',
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'testing',
      AWS_SECRET_ACCESS_KEY: 'testing',
      AWS_ENDPOINT_URL_S3: 'http://127.0.0.1:11111',
    };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    admin = await createModuleApp(AdminApiModule, { logger: false });
    await admin.init();
    adminHeaders = (await adminFixture(admin)).headers;
    jest.spyOn(admin.get(ObjectStoragePort), 'exists').mockResolvedValue(true);
    sign = jest.spyOn(app.get(ObjectStoragePort), 'presignGet');
    await db.query('INSERT INTO users(id) VALUES ($1)', [userId]);
    await db.query('INSERT INTO notification_settings(user_id) VALUES ($1)', [
      userId,
    ]);
    await db.query(
      "INSERT INTO brands(id,name,sort_order) VALUES($1,'Daily 봄빛',1),($2,'노을',2)",
      [brandId, second],
    );
    topic = (await db.query('SELECT id FROM interests LIMIT 1'))[0].id;
    cookie =
      'cosmetic_session=' +
      (await app.get(SessionPort).issue(userId)).sessionId;
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await admin?.close();
    await app?.close();
    await pg?.stop();
  }, 30000);
  beforeEach(async () => {
    await db.query(
      'TRUNCATE products,product_variants,product_images,posts,post_media,post_topics,post_product_tags,media_uploads',
    );
    await db.query('UPDATE product_categories SET is_active=true');
    sign.mockClear();
  });
  const api = () => request(app.getHttpServer());
  const get = (path: string, query = {}) =>
    api().get(path).query(query).set('Cookie', cookie);
  const list = async (path = products, query = {}) =>
    (
      await get(path, query)
        .expect('Cache-Control', 'private, no-store')
        .expect(200)
    ).body;
  const detail = (id: string) => products + '/' + id;
  const variants = (id: string) => detail(id) + '/variants';
  async function register(extra = {}) {
    const response = await request(admin.getHttpServer())
      .post('/api/products')
      .set(adminHeaders)
      .send({
        brandId,
        categoryId: leaf,
        name: 'LED 램프',
        images: [{ objectKey: 'products/photo.webp' }],
        variants: [{}],
        ...extra,
      })
      .expect(201);
    return response.body.data;
  }
  async function media() {
    const id = randomUUID();
    await db.query(
      "INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at) VALUES($1,$2,'IMAGE','image/png',100,$3,$4,100,100,'READY',now()+interval '1 hour')",
      [id, userId, 'temp/' + id, 'post/' + userId + '/images/' + id + '.png'],
    );
    return id;
  }
  const publish = (id: string, option: string) =>
    api()
      .post('/api/posts')
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .send({
        mediaUploadIds: [id],
        topicIds: [topic],
        productTags: [
          {
            productVariantId: option,
            placement: { mediaUploadId: id, x: 0, y: 1 },
          },
        ],
      });

  it('관리자 등록부터 분류·브랜드 검색, 옵션 선택, 발행과 과거 태그 조회까지 이어진다', async () => {
    const product = await register({
      variants: [{ name: '소형', price: 0 }, { name: '대형' }],
      images: Array.from({ length: 20 }, (_, i) => ({
        objectKey: 'products/' + i + '.jpg',
      })),
    });
    const tree = (await list(categories, { productType: 'DEVICE' })).data;
    expect(tree).toHaveLength(25);
    expect(tree.slice(0, 3).map((c: { depth: number }) => c.depth)).toEqual([
      1, 2, 3,
    ]);
    expect(tree[2]).toMatchObject({ id: leaf, isLeaf: true });
    const page = await list(products, {
      query: '  daiLY  ',
      brandId,
      categoryId: root,
      productType: 'DEVICE',
    });
    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({
      id: product.id,
      variantCount: 2,
      soleVariant: null,
      brand: { id: brandId },
    });
    expect(sign).toHaveBeenCalledTimes(1);
    expect((await list(products, { query: '소형' })).data).toEqual([]);
    const item = (await list(detail(product.id))).data;
    expect(item.images).toHaveLength(20);
    expect(item.categoryPath).toHaveLength(3);
    expect(item.images[0].url).toBe(item.coverImageUrl);
    expect(new URL(item.coverImageUrl).searchParams.get('X-Amz-Expires')).toBe(
      '300',
    );
    expect(JSON.stringify(item)).not.toContain('objectKey');
    const options = (await list(variants(item.id))).data;
    expect(options.map((o: { price: number | null }) => o.price)).toEqual([
      0,
      null,
    ]);
    const result = await publish(await media(), options[1].id).expect(201);
    const adminPath = '/api/products/' + item.id;
    const version = (
      await request(admin.getHttpServer())
        .get(adminPath)
        .set(adminHeaders)
        .expect(200)
    ).body.data.version;
    await request(admin.getHttpServer())
      .patch(adminPath)
      .set(adminHeaders)
      .send({ version, status: 'DISCONTINUED', name: '변경' })
      .expect(200);
    const post = (await list('/api/posts/' + result.body.data.id)).data;
    expect(post.productTags[0]).toMatchObject({
      productName: 'LED 램프',
      variantName: '대형',
      productVariantId: options[1].id,
      placement: { x: 0, y: 1 },
    });
    await get(detail(item.id)).expect(404);
  });
  it('관리자·회원 경로와 세션, 없는 대상, 빈 결과, 잘못된 필터를 구분한다', async () => {
    for (const path of [
      categories,
      products,
      detail(randomUUID()),
      variants(randomUUID()),
    ]) {
      await api().get(path).expect(401);
      await api().get(path).set(adminHeaders).expect(401);
      await request(admin.getHttpServer())
        .get(path)
        .set(adminHeaders)
        .expect(404);
    }
    await get('/api/product-categories').expect(404);
    await get(categories, { productType: 'BAD' }).expect(400);
    await get(detail('bad')).expect(400);
    await get(detail(randomUUID())).expect(404);
    await get(variants(randomUUID())).expect(404);
    for (const query of [
      { brandId: randomUUID() },
      { categoryId: randomUUID() },
    ])
      await get(products, query).expect(404);
    for (const query of [
      { brandId: '' },
      { categoryId: 'bad' },
      { categoryId: root, productType: 'COSMETIC' },
      { query: 'a\0' },
      { query: '😊'.repeat(201) },
      { limit: 0 },
      { limit: 51 },
      { limit: 1.5 },
      { limit: [1, 2] },
      { cursor: 'bad' },
      { query: ['a', 'b'] },
      { extra: 1 },
    ])
      await get(products, query).expect(400);
    expect(await list(products, { brandId })).toEqual({
      data: [],
      pagination: { nextCursor: null },
    });
  });
  it('동명 상품과 특수문자를 검색하고 기본과 단일 일반 옵션을 구분한다', async () => {
    const name = '달%_\\' + '가'.repeat(196);
    const a = await register({ name });
    const b = await register({
      name,
      brandId: second,
      variants: [{ name: '기본', price: 0 }],
    });
    for (const query of [
      '',
      '   ',
      '달',
      '%',
      '_',
      '\\',
      name.slice(0, 199),
      name,
    ])
      expect((await list(products, { query })).data).toHaveLength(2);
    expect((await list(products, { query: '%가' })).data).toEqual([]);
    const first = (await list(products, { brandId })).data[0];
    expect(first).toMatchObject({
      id: a.id,
      soleVariant: { name: null, isDefault: true, price: null },
    });
    expect((await list(detail(b.id))).data.soleVariant).toMatchObject({
      name: '기본',
      isDefault: false,
      price: 0,
    });
  });
  it('회원 세션과 사용자 API로 관리 상품을 읽을 수 없다', async () => {
    for (const path of ['/api/products', '/api/products/' + randomUUID()]) {
      await get(path).expect(404);
      await request(admin.getHttpServer())
        .get(path)
        .set('Cookie', cookie)
        .expect(401);
    }
  });
  it('비활성 분류와 상품·옵션은 신규 선택과 발행에서 제외한다', async () => {
    const p = await register(),
      upload = await media();
    const option = (await list(detail(p.id))).data.soleVariant.id;
    for (const statement of [
      "UPDATE products SET status='DRAFT'",
      "UPDATE products SET status='INACTIVE'",
      "UPDATE products SET status='DISCONTINUED'",
      'UPDATE product_variants SET is_active=false',
      'UPDATE product_categories SET is_active=false WHERE parent_id IS NULL',
    ]) {
      await db.query(statement);
      const managed = await request(admin.getHttpServer())
        .get('/api/products/' + p.id)
        .set(adminHeaders)
        .expect(200);
      expect(managed.body.data.isSelectable).toBe(false);
      expect((await list()).data).toEqual([]);
      await get(detail(p.id)).expect(404);
      await get(variants(p.id)).expect(404);
      expect((await publish(upload, option).expect(404)).body.error.code).toBe(
        'POST_PRODUCT_VARIANT_NOT_FOUND',
      );
      if (statement.includes('categories')) {
        expect((await list(categories)).data).toEqual([]);
        await get(products, { categoryId: leaf }).expect(404);
      }
      await db.query(
        "UPDATE products SET status='ACTIVE'; UPDATE product_variants SET is_active=true; UPDATE product_categories SET is_active=true",
      );
    }
    await publish(upload, option).expect(201);
  });
  it('사진 키 오류는 숨기고 서명 장애는 503을 반환한다', async () => {
    const p = await register();
    sign.mockRejectedValueOnce(new StorageUnavailable());
    await get(detail(p.id)).expect(503);
    await db.query("UPDATE product_images SET object_key='users/private.jpg'");
    expect((await list(detail(p.id))).data.coverImageUrl).toBeNull();
    await db.query('DELETE FROM product_images');
    expect((await list(detail(p.id))).data.images).toEqual([]);
    expect(sign).toHaveBeenCalledTimes(1);
  });

  it('같은 시각의 상품 51개를 중복 없이 읽고 다른 필터의 커서를 거부한다', async () => {
    const ids = Array.from({ length: 51 }, () => randomUUID())
      .sort()
      .reverse();
    await db.query(
      `WITH input AS (SELECT id,n FROM unnest($1::uuid[]) WITH ORDINALITY t(id,n)),
p AS (INSERT INTO products(id,brand_id,category_id,name,created_at) SELECT id,$2,$3,'상품'||n,now()+case when n=51 then interval '1 microsecond' else interval '0' end FROM input),
i AS (INSERT INTO product_images(id,product_id,object_key,sort_order) SELECT gen_random_uuid(),id,'products/'||n||'.jpg',0 FROM input)
INSERT INTO product_variants(id,product_id,name,is_default,sort_order) SELECT gen_random_uuid(),id,'기본',true,0 FROM input`,
      [ids, brandId, leaf],
    );
    const first = await list(products, { limit: 1, brandId });
    expect(first.data[0].id).toBe(ids[50]);
    expect(sign).toHaveBeenCalledTimes(1);
    const cursor = first.pagination.nextCursor;
    for (const query of [
      { brandId: second },
      { brandId, query: '상품' },
      { brandId, categoryId: root },
      { brandId, productType: 'DEVICE' },
    ])
      await get(products, { cursor, ...query }).expect(400);
    await db.query("UPDATE products SET status='INACTIVE' WHERE id=$1", [
      ids[50],
    ]);
    const next = await list(products, { limit: 50, brandId, cursor });
    expect(next.data.map((v: { id: string }) => v.id)).toEqual(
      ids.slice(0, 50),
    );
    expect(next.pagination.nextCursor).toBeNull();
    expect((await list()).data).toHaveLength(20);
  });
  it('500개 옵션의 순번 동률과 커서 경계, 한 개만 남은 일반 옵션을 처리한다', async () => {
    const a = await register({
      variants: Array.from({ length: 500 }, (_, i) => ({ name: '옵션' + i })),
    });
    const b = await register({ name: '다른 상품' });
    await db.query(
      'UPDATE product_variants SET sort_order=0 WHERE product_id=$1',
      [a.id],
    );
    const all = (
      await db.query(
        'SELECT id FROM product_variants WHERE product_id=$1 ORDER BY id',
        [a.id],
      )
    ).map((v) => v.id);
    const page = await list(variants(a.id), { limit: 50 });
    expect(page.data.map((v: { id: string }) => v.id)).toEqual(
      all.slice(0, 50),
    );
    const cursor = page.pagination.nextCursor;
    await get(variants(b.id), { cursor }).expect(400);
    await get(products, { cursor }).expect(400);
    for (const limit of [0, 51])
      await get(variants(a.id), { limit }).expect(400);
    await db.query(
      'UPDATE product_variants SET is_active=(id=$2) WHERE product_id=$1',
      [a.id, all[499]],
    );
    const remaining = await list(variants(a.id), { cursor, limit: 1 });
    expect(remaining.data[0]).toMatchObject({ id: all[499], isDefault: false });
    expect(remaining.pagination.nextCursor).toBeNull();
    expect((await list(detail(a.id))).data.soleVariant).toEqual(
      remaining.data[0],
    );
  });
  it('분류의 손상된 경로·4단계와 비활성 자식을 제외한다', async () => {
    const deep = randomUUID(),
      orphan = randomUUID(),
      bad = randomUUID();
    await db.query(
      `INSERT INTO product_categories(id,parent_id,name,product_type,sort_order) VALUES ($1,$2,'4단계','DEVICE',1),($3,gen_random_uuid(),'고아','DEVICE',1),($4,$2,'종류 오류','COSMETIC',2)`,
      [deep, leaf, orphan, bad],
    );
    try {
      const tree = (await list(categories)).data;
      expect(tree).toHaveLength(108);
      for (const id of [deep, orphan, bad])
        await get(products, { categoryId: id }).expect(404);
      await db.query(
        'UPDATE product_categories SET is_active=false WHERE parent_id=$1',
        [leaf],
      );
      expect(
        (await list(categories)).data.find((c: { id: string }) => c.id === leaf)
          .isLeaf,
      ).toBe(false);
    } finally {
      await db.query(
        'DELETE FROM product_categories WHERE id=ANY($1::uuid[])',
        [[deep, orphan, bad]],
      );
    }
  });

  it('발행이 먼저 잠그면 상태 변경이 대기하고 작성 시점의 이름과 태그를 유지한다', async () => {
    const product = await register(),
      upload = await media();
    const client = await app.get(Database).client.$client.connect();
    try {
      await client.query('BEGIN');
      const {
        rows: [{ pid }],
      } = await client.query('SELECT pg_backend_pid() pid');
      await client.query('SELECT FROM media_uploads WHERE id=$1 FOR UPDATE', [
        upload,
      ]);
      const publishing = publish(upload, product.variants[0].id).then((r) => r);
      const publishingPid = await waitingOn(pid);
      const path = '/api/products/' + product.id;
      const {
        body: {
          data: { version },
        },
      } = await request(admin.getHttpServer())
        .get(path)
        .set(adminHeaders)
        .expect(200);
      const change = request(admin.getHttpServer())
        .patch(path)
        .set(adminHeaders)
        .send({ version, status: 'INACTIVE', name: '새 이름' })
        .expect(200)
        .then((r) => r);
      await waitingOn(publishingPid);
      await client.query('COMMIT');
      const [post] = await Promise.all([publishing, change]);
      expect(post.status).toBe(201);
      expect(
        (await list('/api/posts/' + post.body.data.id)).data.productTags[0]
          .productName,
      ).toBe('LED 램프');
      expect((await list()).data).toEqual([]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  it('관리자가 옵션을 먼저 잠그면 발행은 최신 선택 상태를 확인한다', async () => {
    const p = await register({ variants: [{ name: 'A' }, { name: 'B' }] });
    const upload = await media();
    const path = '/api/products/' + p.id;
    const {
      body: { data },
    } = await request(admin.getHttpServer())
      .get(path)
      .set(adminHeaders)
      .expect(200);
    const client = await app.get(Database).client.$client.connect();
    try {
      await client.query('BEGIN');
      const {
        rows: [{ pid }],
      } = await client.query('SELECT pg_backend_pid() pid');
      await client.query(
        'SELECT FROM product_images WHERE product_id=$1 FOR UPDATE',
        [p.id],
      );
      const edit = request(admin.getHttpServer())
        .patch(path)
        .set(adminHeaders)
        .send({
          version: data.version,
          variants: p.variants.map(
            (v: { id: string; name: string }, i: number) => ({
              id: v.id,
              name: v.name,
              price: null,
              isDefault: false,
              isActive: i !== 0,
            }),
          ),
        })
        .expect(200)
        .then((r) => r);
      const editPid = await waitingOn(pid);
      const pending = publish(upload, p.variants[0].id).then((r) => r);
      await waitingOn(editPid);
      await client.query('COMMIT');
      const [, post] = await Promise.all([edit, pending]);
      expect(post.status).toBe(404);
      expect(post.body.error.code).toBe('POST_PRODUCT_VARIANT_NOT_FOUND');
      await publish(upload, p.variants[1].id).expect(201);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  async function waitingOn(pid: number) {
    for (let i = 0; i < 100; i++) {
      const [row] = await db.query(
        'SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',
        [pid],
      );
      if (row) return row.pid as number;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('잠금 대기를 확인할 수 없습니다.');
  }
  it.each(['분류', '상품', '옵션'])(
    '%s 비활성화 잠금 대기 뒤 발행을 거부하고 첨부를 유지한다',
    async (kind) => {
      const p = await register(),
        upload = await media(),
        option = p.variants[0].id;
      const client = await app.get(Database).client.$client.connect();
      try {
        await client.query('BEGIN');
        const {
          rows: [{ pid }],
        } = await client.query('SELECT pg_backend_pid() pid');
        if (kind === '분류')
          await client.query(
            'UPDATE product_categories SET is_active=false WHERE id=$1',
            [root],
          );
        else if (kind === '상품')
          await client.query(
            "UPDATE products SET status='INACTIVE' WHERE id=$1",
            [p.id],
          );
        else
          await client.query(
            'UPDATE product_variants SET is_active=false WHERE id=$1',
            [option],
          );
        const pending = publish(upload, option).then((r) => r);
        await waitingOn(pid);
        expect((await list()).data).toHaveLength(1);
        await client.query('COMMIT');
        const result = await pending;
        expect(result.status).toBe(404);
        expect(result.body.error.code).toBe('POST_PRODUCT_VARIANT_NOT_FOUND');
        expect(await db.query('SELECT id FROM posts')).toEqual([]);
        expect(await db.query('SELECT status FROM media_uploads')).toEqual([
          { status: 'READY' },
        ]);
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    },
  );
  it('선택한 옵션 중 하나라도 비활성이면 모두 롤백하고 20개까지 발행한다', async () => {
    const p = await register({
      variants: Array.from({ length: 21 }, (_, i) => ({ name: '색상' + i })),
    });
    const options = (await list(variants(p.id), { limit: 50 })).data.map(
      (v: { id: string }) => v.id,
    );
    const upload = await media();
    const send = (ids: string[]) =>
      api()
        .post('/api/posts')
        .set('Cookie', cookie)
        .set('X-CSRF-Protection', '1')
        .send({
          mediaUploadIds: [upload],
          topicIds: [topic],
          productTags: ids.map((productVariantId) => ({ productVariantId })),
        });
    await send(options).expect(400);
    await send([options[0], options[0]]).expect(400);
    await db.query('UPDATE product_variants SET is_active=false WHERE id=$1', [
      options[0],
    ]);
    await send(options.slice(0, 20)).expect(404);
    expect(await db.query('SELECT id FROM posts')).toEqual([]);
    await db.query("UPDATE products SET name='새 이름'");
    const posted = await send(options.slice(1)).expect(201);
    const tags = (await list('/api/posts/' + posted.body.data.id)).data
      .productTags;
    expect(tags).toHaveLength(20);
    expect(tags[0].productName).toBe('새 이름');
    expect(
      tags.map((tag: { productVariantId: string }) => tag.productVariantId),
    ).toEqual(options.slice(1));
  });
  if (process.env.CATALOG_LOAD === '1')
    it(
      '상품 10만 건 검색·옵션과 동시 조회를 검증한다',
      () => measureCatalog(app, cookie, sign),
      240000,
    );
  const adminCategories = '/api/product-categories';
  const adminApi = () => request(admin.getHttpServer());
  const category = async (id: string) =>
    (
      await adminApi().get(adminCategories).set(adminHeaders).expect(200)
    ).body.data.find((c: { id: string }) => c.id === id);
  const toggle = (id: string, version: string, isActive: boolean) =>
    adminApi()
      .patch(adminCategories + '/' + id)
      .set(adminHeaders)
      .send({ version, isActive });
  it('상위 분류의 변경은 회원 탐색과 신규 태그에만 반영하고 기존 글을 보존한다', async () => {
    const p = await register();
    const rootRow = await category(root);
    const leafRow = await category(leaf);
    const adminProduct = async () =>
      (
        await adminApi()
          .get('/api/products/' + p.id)
          .set(adminHeaders)
          .expect(200)
      ).body.data;
    const initial = await adminProduct();
    const option = p.variants[0].id;
    const published = await publish(await media(), option).expect(201);
    const path = '/api/posts/' + published.body.data.id;
    const before = (await list(path)).data.productTags;
    const hidden = await toggle(root, rootRow.version, false).expect(200);
    expect(await category(leaf)).toMatchObject({
      version: leafRow.version,
      isActive: true,
      isEffectivelyActive: false,
    });
    expect(
      (await list(categories)).data.map((c: { id: string }) => c.id),
    ).not.toContain(leaf);
    expect((await list()).data).toEqual([]);
    await get(detail(p.id)).expect(404);
    await get(variants(p.id)).expect(404);
    expect(await adminProduct()).toMatchObject({
      version: initial.version,
      status: 'ACTIVE',
      selectionBlockReasons: ['CATEGORY_INACTIVE'],
    });
    expect((await list(path)).data.productTags).toEqual(before);
    const upload = await media();
    await publish(upload, option).expect(404);
    const child = await toggle(leaf, leafRow.version, false).expect(200);
    await toggle(root, hidden.body.data.version, true).expect(200);
    expect((await list()).data).toEqual([]);
    await toggle(leaf, child.body.data.version, true).expect(200);
    await get(detail(p.id)).expect(200);
    await publish(upload, option).expect(201);
    await api()
      .patch(adminCategories + '/' + root)
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .send({ version: rootRow.version, isActive: false })
      .expect(404);
    await api()
      .delete(adminCategories + '/' + root)
      .query({ version: rootRow.version })
      .set('X-CSRF-Protection', '1')
      .expect(404);
  });
  it.each([true, false])(
    '상위 숨김 선점 여부 %s에 따라 발행 시점의 선택 가능 여부를 확인한다',
    async (hideFirst) => {
      const p = await register();
      const target = await category(root);
      const hide = toggle(root, target.version, false),
        send = publish(await media(), p.variants[0].id);
      const pair = await raceAtCategory(
        app.get(Database),
        root,
        hideFirst ? hide : send,
        hideFirst ? send : hide,
      );
      expect(pair[hideFirst ? 0 : 1].status).toBe(200);
      expect(pair[hideFirst ? 1 : 0].status).toBe(hideFirst ? 404 : 201);
      expect(await db.query('SELECT FROM posts')).toHaveLength(
        hideFirst ? 0 : 1,
      );
      expect((await list()).data).toEqual([]);
    },
    20000,
  );
});
