import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { UserApiModule } from '../src/app/user-api.module';
import { Database } from '../src/app/persistence.module';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import { postgresEnv, testDatabase } from './test-database';

describe('PUT /api/posts/:postId/like', () => {
  const env = process.env;
  const author = randomUUID();
  const reader = randomUUID();
  let app: INestApplication;
  let postgres: StartedPostgreSqlContainer;
  let db: ReturnType<typeof testDatabase>;
  let authorCookie: string;
  let readerCookie: string;

  async function login(id: string) {
    await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
    const { sessionId } = await app.get(SessionPort).issue(id);
    return 'cosmetic_session=' + sessionId;
  }
  async function publish() {
    const id = randomUUID();
    await db.query('INSERT INTO posts(id, user_id) VALUES ($1, $2)', [
      id,
      author,
    ]);
    return id;
  }
  function like(id: string, cookie = readerCookie) {
    return request(app.getHttpServer())
      .put('/api/posts/' + id + '/like')
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1');
  }
  function likes(id: string) {
    return db.query(
      'SELECT user_id, created_at::text FROM post_likes WHERE post_id=$1',
      [id],
    );
  }

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(postgres) };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    authorCookie = await login(author);
    readerCookie = await login(reader);
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('세션의 회원으로 등록하고 재시도해도 최초 시각과 한 건을 유지한다', async () => {
    const id = await publish();
    await like(id).send({ userId: author }).expect(204, '');
    const first = await likes(id);
    expect(first).toEqual([
      { user_id: reader, created_at: expect.any(String) },
    ]);
    await like(id).expect(204, '');
    expect(await likes(id)).toEqual(first);
    const another = await publish();
    await like(another).expect(204);
    expect(await likes(another)).toHaveLength(1);
  });
  it('같은 회원이 동시에 100번 요청해도 하나만 저장한다', async () => {
    const id = await publish();
    await Promise.all(
      Array.from({ length: 100 }, () => like(id).expect(204, '')),
    );
    expect(await likes(id)).toEqual([
      { user_id: reader, created_at: expect.any(String) },
    ]);
  }, 30000);
  it('작성자와 다른 회원이 동시에 좋아요를 등록할 수 있다', async () => {
    const id = await publish();
    await Promise.all([
      like(id, authorCookie).expect(204),
      like(id).expect(204),
    ]);
    expect((await likes(id)).map((row) => row.user_id).sort()).toEqual(
      [author, reader].sort(),
    );
  });
  it('유효하지 않은 식별자와 없는 게시글을 구분한다', async () => {
    const invalid = await like('invalid').expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
    const missing = await like(randomUUID()).expect(404);
    expect(missing.body.error.code).toBe('POST_NOT_FOUND');
  });
  it('세션이나 CSRF 헤더가 없으면 저장하지 않는다', async () => {
    const id = await publish();
    const url = '/api/posts/' + id + '/like';
    await request(app.getHttpServer())
      .put(url)
      .set('X-CSRF-Protection', '1')
      .expect(401);
    await request(app.getHttpServer())
      .put(url)
      .set('Cookie', readerCookie)
      .expect(403);
    expect(await likes(id)).toEqual([]);
  });
});
