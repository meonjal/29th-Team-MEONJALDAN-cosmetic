import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { Database, type WriteAdapter } from '../src/app/persistence.module';
import { postgresEnv, testDatabase } from './test-database';
import { createApp } from '../src/app/create-app';
import {
  AdminBrandUseCase,
  CreateBrandCommand,
  BrandUseCase,
} from '../src/brand/application';

it('DB가 설정되지 않으면 브랜드 조회 요청에 503을 반환한다', async () => {
  const env = process.env;
  process.env = { ...env, PGPASSWORD: undefined, PGPASSWORD_FILE: undefined };
  try {
    const app = await createApp({ logger: false });
    try {
      await app.init();
      await request(app.getHttpServer()).get('/api/brands').expect(503);
    } finally {
      await app.close();
    }
  } finally {
    process.env = env;
  }
});

describe('PostgreSQL 연결과 트랜잭션', () => {
  let app: INestApplication;
  let postgres: StartedPostgreSqlContainer;
  const env = process.env;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(postgres) };
    app = await createApp({ logger: false });
    await app.init();
    const db = testDatabase(app.get(Database));
    await db.migrate();
  }, 120000);

  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('PG 환경 변수 기반 연결과 마이그레이션 재실행을 검증한다', async () => {
    const db = testDatabase(app.get(Database));
    await db.migrate();
    const tables = await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    expect(tables.map(({ tablename }) => tablename)).toEqual([
      'admin_login_histories',
      'admin_sessions',
      'admins',
      'brands',
      'in_app_notifications',
      'interests',
      'media_uploads',
      'notification_settings',
      'post_bookmarks',
      'post_comments',
      'post_likes',
      'post_media',
      'post_product_tags',
      'post_topics',
      'posts',
      'product_categories',
      'product_images',
      'product_variants',
      'products',
      'social_accounts',
      'social_login_nonces',
      'storage_object_deletions',
      'user_consents',
      'user_follows',
      'user_interests',
      'user_preferred_brands',
      'user_sessions',
      'users',
    ]);
    expect(await db.query('SELECT id FROM interests')).toHaveLength(10);
    await request(app.getHttpServer())
      .get('/health/readiness')
      .expect(200, { status: 'ok' });
  });

  it('public 업무 테이블과 모든 컬럼에 비어 있지 않은 설명이 있다', async () => {
    const db = testDatabase(app.get(Database));
    // 호환 뷰 및 Drizzle 이력은 제외한다. 삭제된 컬럼과 시스템 컬럼도 검사하지 않는다.
    const missing = await db.query(`
      WITH tables AS (
        SELECT oid, relname FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')
      )
      SELECT relname::text AS target
      FROM tables
      WHERE coalesce(obj_description(oid, 'pg_class'), '') !~ '[^[:space:]]'
      UNION ALL
      SELECT t.relname || '.' || a.attname AS target
      FROM tables t JOIN pg_attribute a ON a.attrelid = t.oid
      WHERE a.attnum > 0 AND NOT a.attisdropped
        AND coalesce(col_description(t.oid, a.attnum), '') !~ '[^[:space:]]'
      ORDER BY target
    `);
    expect(missing.map(({ target }) => target)).toEqual([]);
  });

  it('서버 교체 중 이전 버전이 저장한 동의와 삭제 예약을 새 테이블에서 읽는다', async () => {
    const db = testDatabase(app.get(Database));
    const [{ id }] = await db.query(
      'INSERT INTO users (id) VALUES (gen_random_uuid()) RETURNING id',
    );
    await db.query(
      "INSERT INTO signup_consents (user_id, policy_version, terms_accepted, privacy_accepted, marketing_opt_in) VALUES ($1, 'v1', true, true, false)",
      [id],
    );
    await db.query(
      "INSERT INTO retired_profile_photos (object_key, user_id) VALUES ('old-key', $1)",
      [id],
    );
    await db.query(
      'UPDATE retired_profile_photos SET next_attempt_at = NULL WHERE user_id = $1',
      [id],
    );
    expect(
      await db.query(
        'SELECT policy_version, object_key, next_attempt_at FROM user_consents JOIN storage_object_deletions USING (user_id) WHERE user_id = $1',
        [id],
      ),
    ).toEqual([
      { policy_version: 'v1', object_key: 'old-key', next_attempt_at: null },
    ]);
  });

  it('준비 상태는 공용 풀에서 한 번만 조회한다', async () => {
    const query = jest.spyOn(app.get(Database).client.$client, 'query');
    try {
      await request(app.getHttpServer()).get('/health/readiness').expect(200);
      expect(query).toHaveBeenCalledTimes(1);
    } finally {
      query.mockRestore();
    }
  });

  it('같은 풀을 쓰는 화면 조회는 커밋 후에만 변경을 읽는다', async () => {
    const admin = app.get(AdminBrandUseCase);
    await app.get(TransactionHost).withTransaction(async () => {
      await admin.create(new CreateBrandCommand('미커밋'));
      await expect(
        app.get(BrandUseCase).search({ query: '미커밋', fetchLimit: 1 }),
      ).resolves.toEqual([]);
    });
    await expect(
      app.get(BrandUseCase).search({ query: '미커밋', fetchLimit: 1 }),
    ).resolves.toMatchObject([{ name: '미커밋' }]);
  });

  it('직렬화 실패 시 중첩 쓰기를 롤백한 뒤 전체 작업을 한 번만 커밋한다', async () => {
    const admin = app.get(AdminBrandUseCase);
    const host = app.get<TransactionHost<WriteAdapter>>(TransactionHost);
    let attempts = 0;
    await host.withTransaction(async () => {
      await admin.create(new CreateBrandCommand('재시도'));
      if (++attempts === 1)
        await host.tx.execute(
          sql`DO $$ BEGIN RAISE serialization_failure; END $$`,
        );
    });
    expect(attempts).toBe(2);
    expect(
      await testDatabase(app.get(Database)).query(
        "SELECT FROM brands WHERE name='재시도'",
      ),
    ).toHaveLength(1);
  });

  it('바깥 트랜잭션을 롤백해도 동시에 등록한 별도 요청은 유지된다', async () => {
    const admin = app.get(AdminBrandUseCase);
    const host = app.get(TransactionHost);
    const rollback = host.withTransaction(async () => {
      await admin.create(new CreateBrandCommand('롤백'));
      throw new Error('취소');
    });
    await Promise.all([
      expect(rollback).rejects.toThrow('취소'),
      admin.create(new CreateBrandCommand('유지')),
    ]);
    const rows = await testDatabase(app.get(Database)).query(
      "SELECT name FROM brands WHERE name IN ('롤백', '유지')",
    );
    expect(rows).toEqual([{ name: '유지' }]);
  });
});
