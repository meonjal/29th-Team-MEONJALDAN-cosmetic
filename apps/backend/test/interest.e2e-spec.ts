import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { testDatabase } from './test-database';
import { createApp } from '../src/app/create-app';

describe('관리자 관심사 마스터', () => {
  const env = process.env;
  const key = randomBytes(32).toString('hex');
  const endpoint = '/api/admin/interests';
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: ReturnType<typeof testDatabase>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env = {
      ...env,
      DATABASE_URL: postgres.getConnectionUri(),
      ADMIN_API_KEY: key,
    };
    app = await createApp({ logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.query(readFileSync(join(__dirname, '../db/init.sql'), 'utf8'));
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('시안 순서대로 초기 항목을 제공한다', async () => {
    const rows: { name: string }[] = await db.query(
      'SELECT name FROM interests ORDER BY sort_order',
    );
    expect(rows.map((r) => r.name)).toEqual([
      '립',
      '아이',
      '베이스',
      '치크',
      '네일',
      '디바이스',
      '글로우',
      '데일리',
      '웜톤',
      '쿨톤',
    ]);
  });

  it('오프셋으로 다음 항목을 조회하고 빈 페이지에서도 전체 건수를 제공한다', async () => {
    const page = (query: object) => http().get('/api/interests').query(query);
    const first = await page({ limit: 2 }).expect(200);
    expect(first.body.data.map((row: { name: string }) => row.name)).toEqual([
      '립',
      '아이',
    ]);
    expect(first.body.pagination).toEqual({ offset: 0, limit: 2, total: 10 });
    const next = await page({ offset: 2, limit: 2 }).expect(200);
    expect(next.body.data.map((row: { name: string }) => row.name)).toEqual([
      '베이스',
      '치크',
    ]);
    await page({ offset: 11 }).expect(200, {
      data: [],
      pagination: { offset: 11, limit: 20, total: 10 },
    });
    for (const query of [{ offset: -1 }, { limit: 101 }, { cursor: 'abc' }])
      await page(query).expect(400);
  });

  it('세 경로에서 관리자 인증을 강제하며 키 미설정 시 쓰기를 차단한다', async () => {
    const path = endpoint + '/' + randomUUID();
    await http().post(endpoint).send({ name: '차단' }).expect(401);
    await http()
      .patch(path)
      .set('X-Admin-Api-Key', 'invalid')
      .send({ name: '차단' })
      .expect(401);
    await http()
      .delete(path)
      .set('Authorization', 'Bearer user-token')
      .expect(401);
    delete process.env.ADMIN_API_KEY;
    try {
      await http()
        .post(endpoint)
        .set('X-Admin-Api-Key', key)
        .send({ name: '차단' })
        .expect(503);
    } finally {
      process.env.ADMIN_API_KEY = key;
    }
  });

  it('생성·부분 수정·삭제를 저장하며 누락된 항목은 404를 반환한다', async () => {
    const created = await http()
      .post(endpoint)
      .set('X-Admin-Api-Key', key)
      .send({ name: '  스킨케어  ' })
      .expect(201);
    const { id } = created.body.data;
    expect(created.body.data).toEqual({
      id,
      name: '스킨케어',
      sortOrder: 1000,
    });
    const path = endpoint + '/' + id;
    await http()
      .patch(path)
      .set('X-Admin-Api-Key', key)
      .send({ name: '기초' })
      .expect(200, { data: { id, name: '기초', sortOrder: 1000 } });
    await http()
      .patch(path)
      .set('X-Admin-Api-Key', key)
      .send({ sortOrder: 0 })
      .expect(200, { data: { id, name: '기초', sortOrder: 0 } });
    await http()
      .patch(path)
      .set('X-Admin-Api-Key', key)
      .send({ name: '립' })
      .expect(409);
    expect(
      await db.query('SELECT name, sort_order FROM interests WHERE id=$1', [
        id,
      ]),
    ).toEqual([{ name: '기초', sort_order: 0 }]);
    await http().delete(path).set('X-Admin-Api-Key', key).expect(204, '');
    await http().delete(path).set('X-Admin-Api-Key', key).expect(404);
    await http()
      .patch(path)
      .set('X-Admin-Api-Key', key)
      .send({ name: '기초' })
      .expect(404);
  });

  it('동시 생성에도 동일한 이름은 하나만 등록한다', async () => {
    const responses = await Promise.all(
      ['향수', ' 향수 '].map((name) =>
        http().post(endpoint).set('X-Admin-Api-Key', key).send({ name }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('잘못된 입력과 빈 수정을 거절한다', async () => {
    for (const body of [
      { name: ' ' },
      { name: '가'.repeat(41) },
      { name: '기초', sortOrder: -1 },
      { name: '기초', sortOrder: null },
      { name: '기초', extra: true },
    ]) {
      await http()
        .post(endpoint)
        .set('X-Admin-Api-Key', key)
        .send(body)
        .expect(400);
    }
    await http()
      .patch(endpoint + '/' + randomUUID())
      .set('X-Admin-Api-Key', key)
      .send({})
      .expect(400);
    await http()
      .delete(endpoint + '/invalid')
      .set('X-Admin-Api-Key', key)
      .expect(400);
  });
});
