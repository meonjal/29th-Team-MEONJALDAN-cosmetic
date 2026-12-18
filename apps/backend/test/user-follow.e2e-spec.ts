import { sql } from 'drizzle-orm';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  FollowUserCommand,
  UserFollowUseCase,
  FollowerNotFound,
} from '../src/user/application';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { UserApiModule } from '../src/app/user-api.module';
import { Database, type WriteAdapter } from '../src/app/persistence.module';
import { InvalidSocialCredential } from '../src/auth/application';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import { postgresEnv, testDatabase } from './test-database';

describe('회원 팔로우 관계', () => {
  const env = process.env;
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: ReturnType<typeof testDatabase>;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(postgres) };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  async function member(id: string = randomUUID()) {
    await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
    const { sessionId } = await app.get(SessionPort).issue(id);
    return { id, cookie: 'cosmetic_session=' + sessionId };
  }
  const path = (id: string) => '/api/users/' + id + '/follow';
  function change(
    method: 'put' | 'delete',
    actor: { cookie: string },
    target: string,
  ) {
    return request(app.getHttpServer())
      [method](path(target))
      .set('Cookie', actor.cookie)
      .set('X-CSRF-Protection', '1');
  }
  function rows(id: string) {
    return db.query(
      'SELECT follower_id,created_at::text FROM user_follows WHERE followee_id=$1 ORDER BY follower_id',
      [id],
    );
  }

  it('프로필 미완성 회원도 팔로우하고 재시도 시 시각을 유지하며 해제 후 새로 등록한다', async () => {
    const a = await member();
    const b = await member();
    await change('delete', a, b.id).expect(204, '');
    await change('put', a, b.id)
      .send({ userId: b.id, targetUserId: a.id })
      .expect(204, '');
    const first = await rows(b.id);
    expect(first).toEqual([
      { follower_id: a.id, created_at: expect.any(String) },
    ]);
    await change('put', a, b.id.toUpperCase()).expect(204, '');
    expect(await rows(b.id)).toEqual(first);
    await change('delete', a, b.id).expect(204, '');
    await change('delete', a, b.id).expect(204, '');
    expect(await rows(b.id)).toEqual([]);
    await change('put', a, b.id).expect(204);
    expect((await rows(b.id))[0].created_at).not.toBe(first[0].created_at);
  });

  it('맞팔로우와 제3자의 관계를 분리하고 다른 회원의 관계를 해제하지 않는다', async () => {
    const a = await member(),
      b = await member(),
      c = await member();
    await Promise.all(
      [
        change('put', a, b.id),
        change('put', b, a.id),
        change('put', c, b.id),
        change('put', a, c.id),
      ].map((r) => r.expect(204)),
    );
    await change('delete', c, b.id)
      .send({ userId: a.id, followerId: a.id })
      .expect(204);
    expect((await rows(b.id)).map((r) => r.follower_id)).toEqual([a.id]);
    await change('delete', a, b.id).expect(204);
    expect(await rows(b.id)).toEqual([]);
    expect((await rows(a.id))[0].follower_id).toBe(b.id);
    expect((await rows(c.id))[0].follower_id).toBe(a.id);
  });

  it('언팔로우 후에도 좋아요와 북마크, 댓글을 유지한다', async () => {
    const a = await member(),
      b = await member(),
      post = randomUUID();
    await db.query('INSERT INTO posts(id,user_id) VALUES ($1,$2)', [
      post,
      b.id,
    ]);
    const api = request(app.getHttpServer());
    const headers = { Cookie: a.cookie, 'X-CSRF-Protection': '1' };
    await change('put', a, b.id).expect(204);
    for (const op of ['like', 'bookmark'])
      await api
        .put('/api/posts/' + post + '/' + op)
        .set(headers)
        .expect(204);
    await api
      .post('/api/posts/' + post + '/comments')
      .set(headers)
      .send({ content: '좋아요' })
      .expect(201);
    await change('delete', a, b.id).expect(204);
    expect(
      await db.query(
        'SELECT content FROM post_comments JOIN post_likes USING(post_id,user_id) JOIN post_bookmarks USING(post_id,user_id) WHERE post_id=$1 AND user_id=$2',
        [post, a.id],
      ),
    ).toEqual([{ content: '좋아요' }]);
  });

  it('없는 회원 등록은 404, 해제는 204다', async () => {
    const a = await member(),
      missing = randomUUID();
    const result = await change('put', a, missing).expect(404);
    expect(result.body.error.code).toBe('FOLLOW_TARGET_NOT_FOUND');
    await change('delete', a, missing).expect(204, '');
  });

  it('UUID v4의 최소·최대 비트 조합을 허용한다', async () => {
    const a = await member('00000000-0000-4000-8000-000000000000');
    const b = await member('ffffffff-ffff-4fff-bfff-ffffffffffff');
    await change('put', a, b.id.toUpperCase()).expect(204);
    expect((await rows(b.id))[0].follower_id).toBe(a.id);
    await change('delete', a, b.id).expect(204);
  });

  describe.each(['put', 'delete'] as const)('%s', (method) => {
    it('본인 및 대소문자만 다른 본인을 거부한다', async () => {
      const a = await member();
      for (const id of [a.id, a.id.toUpperCase()]) {
        const r = await change(method, a, id).expect(400);
        expect(r.body.error.code).toBe('SELF_FOLLOW_NOT_ALLOWED');
      }
      expect(await rows(a.id)).toEqual([]);
    });
    it.each([
      '00000000-0000-4000-8000-00000000000',
      '00000000-0000-4000-8000-0000000000000',
      '00000000-0000-5000-8000-000000000000',
      '00000000-0000-4000-c000-000000000000',
      '00000000-0000-4000-8000-00000000000g',
    ])('잘못된 UUID %s', async (id) => {
      const r = await change(method, await member(), id).expect(400);
      expect(r.body.error).toMatchObject({
        code: 'VALIDATION_FAILED',
        fields: { targetUserId: expect.any(Array) },
      });
    });
    it('인증 실패, 잘못된 CSRF, 로그아웃 및 세션 만료 시 기존 상태를 보존한다', async () => {
      const a = await member(),
        b = await member();
      if (method === 'delete') await change('put', a, b.id).expect(204);
      const before = await rows(b.id);
      const api = request(app.getHttpServer());
      await api[method](path(b.id)).set('X-CSRF-Protection', '1').expect(401);
      await change(
        method,
        {
          cookie: a.cookie.replace(
            'cosmetic_session',
            'cosmetic_admin_session',
          ),
        },
        b.id,
      ).expect(401);
      await api[method](path(b.id)).set('Cookie', a.cookie).expect(403);
      await change(method, a, b.id).set('X-CSRF-Protection', '0').expect(403);
      await db.query(
        'UPDATE user_sessions SET expires_at=now() WHERE user_id=$1',
        [a.id],
      );
      await change(method, a, b.id).expect(401);
      const { sessionId } = await app.get(SessionPort).issue(a.id);
      const cookie = 'cosmetic_session=' + sessionId;
      await api
        .post('/api/users/logout')
        .set('Cookie', cookie)
        .set('X-CSRF-Protection', '1')
        .expect(204);
      await change(method, { cookie }, b.id).expect(401);
      expect(await rows(b.id)).toEqual(before);
    });
  });

  it('동시 등록 100건과 해제 100건을 각각 멱등하게 처리한다', async () => {
    const a = await member(),
      b = await member();
    for (const method of ['put', 'delete'] as const) {
      await Promise.all(
        Array.from({ length: 100 }, () =>
          change(method, a, b.id).expect(204, ''),
        ),
      );
      expect(await rows(b.id)).toHaveLength(method === 'put' ? 1 : 0);
    }
  }, 30000);

  it('등록과 해제가 겹쳐도 중복되지 않고 마지막 순차 요청으로 상태를 확정한다', async () => {
    const a = await member(),
      b = await member();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        change(i % 2 ? 'put' : 'delete', a, b.id).expect(204),
      ),
    );
    expect((await rows(b.id)).length).toBeLessThanOrEqual(1);
    await change('delete', a, b.id).expect(204);
    expect(await rows(b.id)).toEqual([]);
  });

  it('외부 트랜잭션 실패 시 등록과 해제를 함께 롤백한다', async () => {
    const a = await member(),
      b = await member();
    await change('put', a, b.id).expect(204);
    const original = await rows(b.id);
    const follows = app.get(UserFollowUseCase);
    await expect(
      app.get(TransactionHost).withTransaction(async () => {
        await follows.unfollow(new FollowUserCommand(a.id, b.id));
        await follows.follow(new FollowUserCommand(b.id, a.id));
        throw new Error('롤백');
      }),
    ).rejects.toThrow('롤백');
    expect(await rows(b.id)).toEqual(original);
    expect(await rows(a.id)).toEqual([]);
  });

  it('세션 검증 직후 행위자가 사라지면 대상 없음과 구분한다', async () => {
    const target = await member();
    await expect(
      app
        .get(UserFollowUseCase)
        .follow(new FollowUserCommand(randomUUID(), target.id)),
    ).rejects.toThrow(FollowerNotFound);
    expect(await rows(target.id)).toEqual([]);
  });

  it('교차 팔로우를 동시에 등록해도 양방향 관계를 모두 저장한다', async () => {
    const a = await member();
    const b = await member();
    await Promise.all([
      change('put', a, b.id).expect(204),
      change('put', b, a.id).expect(204),
    ]);
    expect(await rows(a.id)).toEqual([
      expect.objectContaining({ follower_id: b.id }),
    ]);
    expect(await rows(b.id)).toEqual([
      expect.objectContaining({ follower_id: a.id }),
    ]);
  });

  it('없는 회원의 세션을 발급하지 않고 고아 세션도 인증하지 않는다', async () => {
    const sessions = app.get(SessionPort);
    await expect(sessions.issue(randomUUID())).rejects.toThrow(
      InvalidSocialCredential,
    );
    const a = await member();
    const token = a.cookie.split('=')[1];
    expect(await sessions.findUser(token)).toBe(a.id);
    const host = app.get<TransactionHost<WriteAdapter>>(TransactionHost);
    await expect(
      host.withTransaction(async () => {
        // FK가 있는 테스트 DB에서도 이 트랜잭션 안에서만 고아 세션을 재현한다.
        await host.tx.execute(
          sql`SET LOCAL session_replication_role = replica`,
        );
        await host.tx.execute(
          sql`UPDATE user_sessions SET user_id=${randomUUID()} WHERE user_id=${a.id}`,
        );
        expect(await sessions.findUser(token)).toBeUndefined();
        throw new Error('롤백');
      }),
    ).rejects.toThrow('롤백');
  });

  it('DB가 자기 관계를 차단하고 회원 물리 삭제 시 양방향 관계만 지운다', async () => {
    const a = await member(),
      b = await member(),
      c = await member();
    await expect(
      db.query(
        'INSERT INTO user_follows(follower_id,followee_id) VALUES ($1,$1)',
        [a.id],
      ),
    ).rejects.toMatchObject({ constraint: 'user_follows_not_self' });
    await change('put', a, b.id).expect(204);
    await change('put', b, a.id).expect(204);
    await change('put', c, b.id).expect(204);
    await db.removeParent('users', a.id);
    expect(await rows(a.id)).toEqual([]);
    expect((await rows(b.id)).map((r) => r.follower_id)).toEqual([c.id]);
    await change('put', a, b.id).expect(401);
  });
});
