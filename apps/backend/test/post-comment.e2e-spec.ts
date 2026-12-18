import { NotificationTx } from '../src/in-app-notification/application/notification.tx';
import { PgDialect } from 'drizzle-orm/pg-core';
import { commentPageSql } from '../src/post-comment/infra-persistence/query/post-comment-query.adapter';
import { encodeCommentCursor } from '../src/post-comment/presentation/comment-cursor';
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

describe('게시글 댓글', () => {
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
    await db.query('INSERT INTO notification_settings(user_id) VALUES ($1)', [
      id,
    ]);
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
  const api = () => request(app.getHttpServer());
  const path = (post: string) => '/api/posts/' + post + '/comments';
  const headers = (Cookie = readerCookie) => ({
    Cookie,
    'X-CSRF-Protection': '1',
  });
  const page = (post: string, query = {}, cookie = readerCookie) =>
    api().get(path(post)).query(query).set('Cookie', cookie);
  const edit = (
    url: string,
    content: string,
    expectedVersion = 1,
    cookie = readerCookie,
  ) => api().patch(url).set(headers(cookie)).send({ content, expectedVersion });
  const erase = (url: string, cookie = readerCookie) =>
    api().delete(url).set(headers(cookie));
  async function add(post: string, cookie = readerCookie) {
    const id = (await comment(post, { content: '질문' }, cookie).expect(201))
      .body.data.id;
    return { id, url: path(post) + '/' + id };
  }
  const inbox = '/api/users/me/notifications';
  const unread = async () =>
    (
      await api()
        .get(inbox + '/unread-count')
        .set(headers(authorCookie))
        .expect(200)
    ).body.data.count;
  it('현재 프로필과 글쓴이·본인 표시, 동일 문구의 독립적인 수정과 삭제를 검증한다', async () => {
    const post = await publish();
    const before = await unread();
    await page(post).expect(200, {
      data: [],
      pagination: { nextCursor: null },
    });
    const a = await add(post),
      b = await add(post);
    await add(post, authorCookie);
    await db.query("UPDATE users SET nickname='지수' WHERE id=$1", [reader]);
    for (const cookie of [readerCookie, authorCookie]) {
      const { body } = await page(post, {}, cookie)
        .expect('Cache-Control', 'private, no-store')
        .expect(200);
      expect(body.data[0]).toMatchObject({
        id: a.id,
        version: 1,
        editedAt: null,
        author: {
          id: reader,
          nickname: '지수',
          profileImageUrl: null,
          isPostAuthor: false,
        },
        viewer: { isAuthor: cookie === readerCookie },
      });
      expect(body.data[2]).toMatchObject({
        author: { id: author, isPostAuthor: true },
        viewer: { isAuthor: cookie === authorCookie },
      });
      expect(body.data[0]).not.toHaveProperty('profileKey');
    }
    expect((await edit(a.url, ' 질문 ').expect(200)).body.data).toMatchObject({
      version: 1,
      editedAt: null,
    });
    expect((await edit(a.url, ' 답변 ').expect(200)).body.data).toMatchObject({
      version: 2,
      content: '답변',
      editedAt: expect.any(String),
    });
    expect((await page(post)).body.data[0].id).toBe(a.id);
    expect(await unread()).toBe(before + 2);
    await erase(a.url).expect(204);
    await erase(a.url).expect(204);
    await erase(a.url, authorCookie).expect(404);
    await edit(a.url, '복원', 2).expect(404);
    expect(await unread()).toBe(before + 1);
    expect((await page(post)).body.data[0].id).toBe(b.id);
    expect(
      await db.query(
        'SELECT content,deleted_at FROM post_comments WHERE id=$1',
        [a.id],
      ),
    ).toEqual([{ content: null, deleted_at: expect.any(Date) }]);
    const [{ id }] = await db.query(
      'SELECT id FROM in_app_notifications WHERE comment_id=$1',
      [b.id],
    );
    await api()
      .put(inbox + '/' + id + '/read')
      .set(headers(authorCookie))
      .expect(204);
    await erase(b.url).expect(204);
    await api()
      .put(inbox + '/' + id + '/read')
      .set(headers(authorCookie))
      .expect(404);
    expect(await unread()).toBe(before);
  });
  it('인증, CSRF, 다른 글 조합과 소유권을 검사한다', async () => {
    const post = await publish(),
      other = await publish();
    const { id, url } = await add(post);
    await api().get(path(post)).expect(401);
    await page(post, {}, 'cosmetic_admin_session=' + randomUUID()).expect(401);
    await page(randomUUID()).expect(404);
    await page('bad').expect(400);
    for (const method of ['patch', 'delete'] as const) {
      await api()[method](url).set('Cookie', readerCookie).expect(403);
      await api()[method](url).set('X-CSRF-Protection', '1').expect(401);
    }
    for (const target of [
      path(other) + '/' + id,
      path(post) + '/' + randomUUID(),
    ]) {
      await edit(target, 'x').expect(404);
      await erase(target).expect(404);
    }
    await edit(url, 'x', 1, authorCookie).expect(403);
    await erase(url, authorCookie).expect(403);
    for (const body of [
      { content: 'x' },
      { expectedVersion: 1 },
      { content: 'x', expectedVersion: 1, userId: author },
      ...[0, -1, 1.5, '1', 2147483648].map((expectedVersion) => ({
        content: 'x',
        expectedVersion,
      })),
    ])
      await api().patch(url).set(headers()).send(body).expect(400);
    for (const value of ['', '  ', 'a\0b', '😊'.repeat(201)])
      await edit(url, value).expect(400);
    let version = 1;
    for (const content of [
      '가',
      '😊'.repeat(199),
      '😊'.repeat(200),
      'e\u0301\n일반 텍스트',
    ]) {
      expect(
        (await edit(url, content, version++).expect(200)).body.data.content,
      ).toBe(content);
    }
  });
  it('동일 시각과 마이크로초를 구분하고 경계 댓글 삭제 뒤 이어 읽는다', async () => {
    const post = await publish();
    const ids = Array.from({ length: 51 }, () => randomUUID()).sort();
    await db.query(
      "INSERT INTO post_comments(id,post_id,user_id,content,created_at) SELECT id,$1,$2,'x','2026-01-01'::timestamptz+case when n=51 then interval '0' else interval '1 microsecond' end FROM unnest($3::uuid[]) WITH ORDINALITY AS t(id,n)",
      [post, reader, ids],
    );
    const ordered = [ids[50], ...ids.slice(0, 50)];
    for (const query of [
      { limit: 0 },
      { limit: 51 },
      { limit: 1.1 },
      { cursor: '' },
      { cursor: 'invalid' },
      { limit: [1, 2] },
    ])
      await page(post, query).expect(400);
    expect((await page(post)).body.data).toHaveLength(20);
    const cursor = (await page(post, { limit: 1 })).body.pagination.nextCursor;
    await page(await publish(), { cursor }).expect(400);
    await erase(path(post) + '/' + ordered[0]).expect(204);
    const { body } = await page(post, { limit: 50, cursor }).expect(200);
    expect(body.data.map((c: { id: string }) => c.id)).toEqual(
      ordered.slice(1),
    );
    expect(body.pagination.nextCursor).toBeNull();
  });
  it('같은 버전의 동시 수정은 하나만 반영하고 읽음·삭제 경합 시 알림을 남기지 않는다', async () => {
    const post = await publish();
    const { id, url } = await add(post);
    const statuses = (
      await Promise.all(
        Array.from({ length: 10 }, (_, i) => edit(url, String(i))),
      )
    )
      .map((r) => r.status)
      .sort();
    expect(statuses).toEqual([200, ...Array(9).fill(409)]);
    const [n] = await db.query(
      'SELECT id FROM in_app_notifications WHERE comment_id=$1',
      [id],
    );
    const [update, read, ...deletes] = await Promise.all([
      edit(url, '새 내용', 2),
      api()
        .put(inbox + '/' + n.id + '/read')
        .set(headers(authorCookie)),
      ...Array.from({ length: 8 }, () => erase(url)),
    ]);
    expect([200, 404]).toContain(update.status);
    expect([204, 404]).toContain(read.status);
    expect(deletes.every((r) => r.status === 204)).toBe(true);
    expect(
      await db.query(
        'SELECT id FROM in_app_notifications WHERE comment_id=$1',
        [id],
      ),
    ).toHaveLength(0);
    expect((await page(post)).body.data).toEqual([]);
  });
  it('알림 제거 실패 시 댓글 삭제를 롤백한다', async () => {
    const post = await publish(),
      { url } = await add(post);
    await db.query(
      'ALTER TABLE in_app_notifications RENAME TO unavailable_notifications',
    );
    try {
      await erase(url).expect(500);
    } finally {
      await db.query(
        'ALTER TABLE unavailable_notifications RENAME TO in_app_notifications',
      );
    }
    expect((await page(post)).body.data).toHaveLength(1);
    await erase(url).expect(204);
  });

  it('알림 비활성화와 만료 후 삭제, 서로 다른 댓글 동시 변경을 처리한다', async () => {
    const post = await publish(),
      before = await unread();
    await db.query(
      'UPDATE notification_settings SET post_comment_enabled=false WHERE user_id=$1',
      [author],
    );
    const a = await add(post);
    await db.query(
      'UPDATE notification_settings SET post_comment_enabled=true WHERE user_id=$1',
      [author],
    );
    const b = await add(post),
      c = await add(post);
    await db.query(
      "UPDATE in_app_notifications SET created_at=now()-interval '31 days' WHERE comment_id=$1",
      [b.id],
    );
    await Promise.all([
      edit(a.url, '하나').expect(200),
      edit(b.url, '둘').expect(200),
      erase(c.url).expect(204),
    ]);
    expect(await unread()).toBe(before);
    expect(
      await db.query(
        'SELECT id FROM in_app_notifications WHERE comment_id=$1',
        [a.id],
      ),
    ).toEqual([]);
    await Promise.all([
      erase(a.url).expect(204),
      erase(b.url).expect(204),
      app.get(NotificationTx).purgeExpired(),
    ]);
    expect(
      await db.query('SELECT id FROM in_app_notifications WHERE post_id=$1', [
        post,
      ]),
    ).toEqual([]);
  });
  if (process.env.POST_LIST_LOAD === '1')
    it('단일 글 댓글 10만 개와 90% 삭제 이후 첫·중간·마지막 페이지를 검증한다', async () => {
      const postId = await publish();
      await db.query(
        `INSERT INTO post_comments(id,post_id,user_id,content,created_at)
SELECT gen_random_uuid(),$1,$2,n::text,'2026-01-01'::timestamptz+n*interval '1 microsecond' FROM generate_series(1,100000)n`,
        [postId, reader],
      );
      function report(label: string, times: number[]) {
        times.sort((a, b) => a - b);
        console.log(
          'COMMENT_LOAD',
          label,
          JSON.stringify({
            samples: times.length,
            p50: times[Math.ceil(times.length * 0.5) - 1],
            p95: times[Math.ceil(times.length * 0.95) - 1],
            max: times[times.length - 1],
          }),
        );
      }
      for (const total of [100000, 10000]) {
        if (total === 10000)
          await db.query(
            'UPDATE post_comments SET content=NULL,deleted_at=now() WHERE post_id=$1 AND content::integer%10<>0',
            [postId],
          );
        await db.query('VACUUM ANALYZE post_comments');
        const calls: Array<() => Promise<number>> = [];
        for (const offset of [0, total / 2, total - 50]) {
          const [after] = offset
            ? await db.query(
                `SELECT id,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at FROM post_comments WHERE post_id=$1 AND deleted_at IS NULL ORDER BY created_at,id OFFSET $2 LIMIT 1`,
                [postId, offset - 1],
              )
            : [];
          const { sql, params } = new PgDialect().sqlToQuery(
            commentPageSql({ postId, viewerId: reader, after, limit: 50 }),
          );
          const plan = (
            await db.query('EXPLAIN (ANALYZE,BUFFERS) ' + sql, params)
          )
            .map((row) => row['QUERY PLAN'])
            .join(' ');
          expect(plan).toMatch(
            /Index .*Scan .*post_comments_(active|post)_idx/,
          );
          console.log(
            'COMMENT_INDEX',
            total,
            offset,
            plan.match(/post_comments_\w+_idx/)?.[0],
          );
          const query = after
            ? { limit: 50, cursor: encodeCommentCursor(postId, after) }
            : { limit: 50 };
          const measure = async () => {
            const start = performance.now();
            const { body } = await page(postId, query).expect(200);
            const elapsed = performance.now() - start;
            expect(
              body.data.map((c: { content: string }) => Number(c.content)),
            ).toEqual(
              Array.from(
                { length: 50 },
                (_, i) => (offset + i + 1) * (100000 / total),
              ),
            );
            expect(!!body.pagination.nextCursor).toBe(offset < total - 50);
            return elapsed;
          };
          calls.push(measure);
          await measure();
          const times = [];
          for (let i = 0; i < 30; i++) times.push(await measure());
          report(total + ' offset ' + offset, times);
        }
        report(
          total + ' concurrent',
          await Promise.all(
            Array.from({ length: 30 }, (_, i) => calls[i % 3]()),
          ),
        );
      }
    }, 120000);
});
