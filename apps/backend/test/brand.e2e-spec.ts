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

describe('관리자 브랜드 마스터', () => {
  const env = process.env;
  const key = randomBytes(32).toString('hex');
  const endpoint = '/api/admin/brands';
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

  it('이름 일부로 검색하고 빈 검색과 결과 없음을 구분한다', async () => {
    const endpoint = '/api/admin/brands';
    const {
      body: { data: item },
    } = await http()
      .post(endpoint)
      .set('X-Admin-Api-Key', key)
      .send({ name: 'Glow_%', sortOrder: 0 })
      .expect(201);
    for (const query of [' GLo ', '_%', '%']) {
      await http()
        .get('/api/brands')
        .query({ query })
        .expect(200, { data: [item], pagination: { nextCursor: null } });
    }
    await http()
      .get('/api/brands')
      .query({ query: '없는브랜드' })
      .expect(200, { data: [], pagination: { nextCursor: null } });
    const { body: list } = await http().get('/api/brands').expect(200);
    expect(list.data[0]).toEqual(item);
    await http()
      .delete(endpoint + '/' + item.id)
      .set('X-Admin-Api-Key', key)
      .expect(204);
  });

  it('표시 순서가 같은 검색 결과를 UUID 순으로 이어 읽는다', async () => {
    const ids = [randomUUID(), randomUUID(), randomUUID()].sort();
    for (const [index, id] of ids.entries())
      await db.query(
        'INSERT INTO brands(id,name,sort_order) VALUES ($1,$2,5)',
        [id, 'Page' + index],
      );
    const search = (query: object) => http().get('/api/brands').query(query);
    const first = await search({ query: 'page', limit: 2 }).expect(200);
    expect(first.body.data.map((row: { id: string }) => row.id)).toEqual(
      ids.slice(0, 2),
    );
    const cursor = first.body.pagination.nextCursor;
    expect(typeof cursor).toBe('string');
    await db.query('DELETE FROM brands WHERE id=$1', [ids[1]]);
    const last = await search({ query: 'page', limit: 2, cursor }).expect(200);
    expect(last.body.data.map((row: { id: string }) => row.id)).toEqual(
      ids.slice(2),
    );
    expect(last.body.pagination.nextCursor).toBeNull();
    for (const invalid of [
      { cursor: 'bad' },
      { query: 'different', cursor },
      { limit: 101 },
      { limit: 0 },
    ])
      await search(invalid).expect(400);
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
      .send({ name: '피치룸' })
      .expect(409, {
        error: {
          code: 'BRAND_NAME_CONFLICT',
          message: '이미 사용 중인 브랜드 이름입니다.',
        },
      });
    expect(
      await db.query('SELECT name, sort_order FROM brands WHERE id=$1', [id]),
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
