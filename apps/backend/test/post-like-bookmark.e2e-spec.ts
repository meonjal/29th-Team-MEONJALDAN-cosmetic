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

describe('게시글 좋아요와 북마크', () => {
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

  const actions = [
    {
      action: 'like',
      query:
        'SELECT user_id, created_at::text FROM post_likes WHERE post_id=$1',
    },
    {
      action: 'bookmark',
      query:
        'SELECT user_id, created_at::text FROM post_bookmarks WHERE post_id=$1',
    },
  ];

  describe.each(actions)(
    'PUT /api/posts/:postId/$action',
    ({ action, query }) => {
      function register(id: string, cookie = readerCookie) {
        return request(app.getHttpServer())
          .put('/api/posts/' + id + '/' + action)
          .set('Cookie', cookie)
          .set('X-CSRF-Protection', '1');
      }
      const rows = (id: string) => db.query(query, [id]);

      it('세션의 회원으로 등록하고 재시도해도 최초 시각과 한 건을 유지한다', async () => {
        const id = await publish();
        await register(id).send({ userId: author }).expect(204, '');
        const first = await rows(id);
        expect(first).toEqual([
          { user_id: reader, created_at: expect.any(String) },
        ]);
        await register(id).expect(204, '');
        expect(await rows(id)).toEqual(first);
        const another = await publish();
        await register(another).expect(204);
        expect(await rows(another)).toHaveLength(1);
      });
      it('같은 회원이 동시에 100번 요청해도 하나만 저장한다', async () => {
        const id = await publish();
        await Promise.all(
          Array.from({ length: 100 }, () => register(id).expect(204, '')),
        );
        expect(await rows(id)).toEqual([
          { user_id: reader, created_at: expect.any(String) },
        ]);
      }, 30000);
      it('작성자와 다른 회원이 동시에 등록할 수 있다', async () => {
        const id = await publish();
        await Promise.all([
          register(id, authorCookie).expect(204),
          register(id).expect(204),
        ]);
        expect((await rows(id)).map((row) => row.user_id).sort()).toEqual(
          [author, reader].sort(),
        );
      });
      it('유효하지 않은 식별자와 없는 게시글을 구분한다', async () => {
        const invalid = await register('invalid').expect(400);
        expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
        const missing = await register(randomUUID()).expect(404);
        expect(missing.body.error.code).toBe('POST_NOT_FOUND');
      });
      it('세션이나 CSRF 헤더가 없으면 저장하지 않는다', async () => {
        const id = await publish();
        const url = '/api/posts/' + id + '/' + action;
        await request(app.getHttpServer())
          .put(url)
          .set('X-CSRF-Protection', '1')
          .expect(401);
        await request(app.getHttpServer())
          .put(url)
          .set('Cookie', readerCookie)
          .expect(403);
        expect(await rows(id)).toEqual([]);
      });

      it('로그아웃한 회원의 기존 세션을 거부한다', async () => {
        const id = await publish();
        const cookie = await login(randomUUID());
        await request(app.getHttpServer())
          .post('/api/users/logout')
          .set('Cookie', cookie)
          .set('X-CSRF-Protection', '1')
          .expect(204);
        await register(id, cookie).expect(401);
        expect(await rows(id)).toEqual([]);
      });
    },
  );

  describe.each(actions)(
    'DELETE /api/posts/:postId/$action',
    ({ action, query }) => {
      const url = (id: string) => '/api/posts/' + id + '/' + action;
      function cancel(id: string, cookie = readerCookie) {
        return request(app.getHttpServer())
          .delete(url(id))
          .set('Cookie', cookie)
          .set('X-CSRF-Protection', '1');
      }
      async function save(id: string, cookie = readerCookie) {
        await request(app.getHttpServer())
          .put(url(id))
          .set('Cookie', cookie)
          .set('X-CSRF-Protection', '1')
          .expect(204);
      }
      const owners = (id: string) =>
        db
          .query(query, [id])
          .then((rows) => rows.map(({ user_id }) => ({ user_id })));

      it('본문의 회원 식별자를 무시하고 세션 회원의 해당 기록만 취소한다', async () => {
        const id = await publish();
        const another = await publish();
        await save(id);
        await save(id, authorCookie);
        await save(another);
        await cancel(id).send({ userId: author }).expect(204, '');
        await cancel(id).expect(204, '');
        expect(await owners(id)).toEqual([{ user_id: author }]);
        expect(await owners(another)).toEqual([{ user_id: reader }]);
        await cancel(id, authorCookie).expect(204);
        expect(await owners(id)).toEqual([]);
      });
      it('취소 후 다시 등록하면 새 등록 시각을 기록한다', async () => {
        const id = await publish();
        await save(id);
        const [first] = await db.query(query, [id]);
        await cancel(id).expect(204);
        expect(await owners(id)).toEqual([]);
        await save(id);
        const [again] = await db.query(query, [id]);
        expect(again.user_id).toBe(reader);
        expect(again.created_at).not.toBe(first.created_at);
      });
      it('동시에 100번 취소해도 등록 기록이 남지 않는다', async () => {
        const id = await publish();
        await save(id);
        await Promise.all(
          Array.from({ length: 100 }, () => cancel(id).expect(204, '')),
        );
        expect(await owners(id)).toEqual([]);
      }, 30000);
      it('저장한 적 없거나 게시글이 없어도 성공하고 잘못된 식별자는 거부한다', async () => {
        await cancel(await publish()).expect(204, '');
        await cancel(randomUUID()).expect(204, '');
        const invalid = await cancel('invalid').expect(400);
        expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
      });
      it('인증 또는 CSRF 검증 실패 시 등록 기록을 유지한다', async () => {
        const id = await publish();
        const user = randomUUID();
        const cookie = await login(user);
        await save(id, cookie);
        const api = request(app.getHttpServer());
        await api.delete(url(id)).set('X-CSRF-Protection', '1').expect(401);
        await api.delete(url(id)).set('Cookie', cookie).expect(403);
        await api
          .post('/api/users/logout')
          .set('Cookie', cookie)
          .set('X-CSRF-Protection', '1')
          .expect(204);
        await cancel(id, cookie).expect(401);
        expect(await owners(id)).toEqual([{ user_id: user }]);
      });
    },
  );
});
