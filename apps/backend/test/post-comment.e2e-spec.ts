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

describe('POST /api/posts/:postId/comments', () => {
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
  function comment(
    id: string,
    body: Record<string, unknown>,
    cookie = readerCookie,
  ) {
    return request(app.getHttpServer())
      .post('/api/posts/' + id + '/comments')
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .send(body);
  }
  function rows(id: string) {
    return db.query(
      'SELECT id, user_id, content FROM post_comments WHERE post_id=$1',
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

  it('같은 회원의 반복 작성과 여러 회원의 동시 작성을 모두 별개의 댓글로 저장한다', async () => {
    const id = await publish();
    const content = '😊'.repeat(200);
    const responses = await Promise.all(
      [readerCookie, readerCookie, authorCookie].map((cookie) =>
        comment(id, { content }, cookie).expect(201),
      ),
    );
    const stored = await rows(id);
    expect(stored.map((row) => row.id).sort()).toEqual(
      responses.map((res) => res.body.data.id).sort(),
    );
    expect(stored.map((row) => row.user_id).sort()).toEqual(
      [reader, reader, author].sort(),
    );
    expect(stored.every((row) => row.content === content)).toBe(true);
  });
  it('DB에서도 200자를 넘는 댓글을 거절한다', async () => {
    const id = await publish();
    const { body } = await comment(id, { content: '댓글' }).expect(201);
    await expect(
      db.query('UPDATE post_comments SET content=$1 WHERE id=$2', [
        '가'.repeat(201),
        body.data.id,
      ]),
    ).rejects.toMatchObject({ constraint: 'post_comments_content_check' });
  });
  it.each(['', ' \n\t', 'a\0b', '😊'.repeat(201)])(
    '유효하지 않은 본문을 저장하지 않는다 (%#)',
    async (content) => {
      const id = await publish();
      const response = await comment(id, { content }).expect(400);
      expect(response.body.error.code).toBe('POST_COMMENT_INVALID_CONTENT');
      expect(await rows(id)).toEqual([]);
    },
  );
  it.each([
    {},
    { content: null },
    { content: 123 },
    { content: ['텍스트'] },
    { content: '답글', parentCommentId: randomUUID() },
    { content: '첨부', mediaUploadIds: [randomUUID()] },
    { content: '위조', userId: author },
  ])('필수 문자열과 허용 필드를 검사한다 (%#)', async (body) => {
    const id = await publish();
    const response = await comment(id, body).expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(await rows(id)).toEqual([]);
  });
  it('잘못된 게시글 ID와 존재하지 않는 게시글을 구분한다', async () => {
    const body = { content: '테스트' };
    await comment('invalid', body).expect(400);
    const missing = await comment(randomUUID(), body).expect(404);
    expect(missing.body.error.code).toBe('POST_NOT_FOUND');
  });
  it('인증 또는 CSRF 검증에 실패하면 댓글을 저장하지 않는다', async () => {
    const id = await publish();
    const url = '/api/posts/' + id + '/comments';
    const api = request(app.getHttpServer());
    await api
      .post(url)
      .set('X-CSRF-Protection', '1')
      .send({ content: '댓글' })
      .expect(401);
    await api
      .post(url)
      .set('Cookie', readerCookie)
      .send({ content: '댓글' })
      .expect(403);
    expect(await rows(id)).toEqual([]);
  });
});
