import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { sql, type SQL } from 'drizzle-orm';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { Database } from '../src/app/persistence.module';
import { UserApiModule } from '../src/app/user-api.module';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import { ObjectStoragePort } from '../src/storage/application';
import { postgresEnv, testDatabase } from './test-database';

describe('팔로잉 게시글 동시 조회', () => {
  const env = process.env;
  let pg: StartedPostgreSqlContainer;
  let app: INestApplication;
  const reader = randomUUID();
  const author = randomUUID();

  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(pg) };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    await testDatabase(app.get(Database)).migrate();
    jest
      .spyOn(app.get(ObjectStoragePort), 'presignGet')
      .mockResolvedValue('https://example.org/signed');
  }, 120000);

  afterAll(async () => {
    jest.restoreAllMocks();
    process.env = env;
    await app?.close();
    await pg?.stop();
  }, 30000);

  function publish(id: string, date: string) {
    const file = randomUUID();
    return sql`
      WITH post AS (
        INSERT INTO posts(id,user_id,content,created_at)
        VALUES (${id},${author},'공개 글',${date})
      ), topic AS (
        INSERT INTO post_topics(post_id,interest_id)
        SELECT ${id},id FROM interests ORDER BY sort_order LIMIT 1
      ), upload AS (
        INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,
          temp_key,object_key,width,height,status,expires_at)
        VALUES (${file},${author},'IMAGE','image/png',100,${'temp/' + file},
          ${'post/' + author + '/images/' + file + '.png'},800,600,'ATTACHED',now()+interval '1 day')
      )
      INSERT INTO post_media(id,post_id,media_upload_id,sort_order)
      VALUES (gen_random_uuid(),${id},${file},0)`;
  }

  it('팔로우·발행·삭제·해제 중에도 쓰기를 기다리지 않고 커밋된 글만 읽는다', async () => {
    const db = app.get(Database).client;
    await db.execute(sql`INSERT INTO users(id) VALUES (${reader}),(${author})`);
    const session = await app.get(SessionPort).issue(reader);
    const older = randomUUID();
    const newer = randomUUID();
    await db.execute(publish(older, '2026-01-01T00:00:00Z'));

    async function expectFeed(ids: string[]) {
      const { body } = await request(app.getHttpServer())
        .get('/api/users/me/following-posts')
        .set('Cookie', 'cosmetic_session=' + session.sessionId)
        .expect(200);
      expect(body.data.map((post: { id: string }) => post.id)).toEqual(ids);
      expect(body.pagination.nextCursor).toBeNull();
    }

    async function change(statement: SQL, before: string[], after: string[]) {
      await db.transaction(async (tx) => {
        await tx.execute(statement);
        await expectFeed(before);
      });
      await expectFeed(after);
    }

    await change(
      sql`INSERT INTO user_follows(follower_id,followee_id) VALUES (${reader},${author})`,
      [],
      [older],
    );
    await change(
      publish(newer, '2026-01-02T00:00:00Z'),
      [older],
      [newer, older],
    );
    await change(
      sql`UPDATE posts SET deleted_at=now(), content=NULL WHERE id=${newer}`,
      [newer, older],
      [older],
    );
    await change(
      sql`DELETE FROM user_follows WHERE follower_id=${reader} AND followee_id=${author}`,
      [older],
      [],
    );
  }, 15000);
});
