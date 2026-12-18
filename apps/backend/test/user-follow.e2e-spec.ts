import { ObjectStoragePort } from '../src/storage/application';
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
  function get(actor: { cookie: string }, route: string) {
    return request(app.getHttpServer())
      .get('/api/users/' + route)
      .set('Cookie', actor.cookie);
  }
  it('본인과 상대의 활동 수, 관계 방향과 공개 필드를 구분한다', async () => {
    const a = await member(),
      b = await member(),
      c = await member();
    await db.query(
      'INSERT INTO posts(id,user_id) SELECT gen_random_uuid(),$1 FROM generate_series(1,3)',
      [b.id],
    );
    await change('put', a, b.id).expect(204);
    await change('put', c, b.id).expect(204);
    await change('put', b, a.id).expect(204);
    await change('put', a, c.id).expect(204);
    const profile = {
      userId: b.id,
      postCount: 3,
      followerCount: 2,
      followingCount: 1,
      nickname: null,
      profileImageUrl: null,
      profileImageUrls: [],
      interests: [],
      preferredBrands: [],
    };
    await get(b, 'me/profile').expect(200, {
      data: { ...profile, profileImageObjectKeys: [] },
    });
    await get(a, b.id.toUpperCase() + '/profile')
      .expect('Cache-Control', 'private, no-store')
      .expect(200, {
        data: { ...profile, viewer: { isMe: false, isFollowing: true } },
      });
    await get(b, b.id + '/profile').expect(200, {
      data: { ...profile, viewer: { isMe: true, isFollowing: false } },
    });
    const item = (userId: string, isMe: boolean, isFollowing: boolean) => ({
      userId,
      nickname: null,
      profileImageUrl: null,
      viewer: { isMe, isFollowing },
    });
    await get(a, b.id + '/followers').expect(200, {
      data: [item(c.id, false, true), item(a.id, true, false)],
      pagination: { nextCursor: null },
    });
    await get(c, b.id + '/followings').expect(200, {
      data: [item(a.id, false, false)],
      pagination: { nextCursor: null },
    });
    await change('delete', a, b.id).expect(204);
    expect(
      (await get(a, b.id + '/profile').expect(200)).body.data,
    ).toMatchObject({ followerCount: 1, viewer: { isFollowing: false } });
    await change('put', a, b.id).expect(204);
    expect(
      (await get(a, b.id + '/followers?limit=1').expect(200)).body.data,
    ).toEqual([item(a.id, true, false)]);
  });
  it('본인 계정만 조회하고 소셜 식별자와 원본 이메일은 반환하지 않는다', async () => {
    const a = await member(),
      b = await member();
    await get(a, 'me/account').expect(404);
    await db.query(
      "INSERT INTO social_accounts(provider,subject,user_id) VALUES ('kakao','hidden',$1),('apple','other',$2)",
      [a.id, b.id],
    );
    await db.query("UPDATE users SET email='beauty@example.com' WHERE id=$1", [
      a.id,
    ]);
    await get(a, 'me/account')
      .expect('Cache-Control', 'private, no-store')
      .expect(200, {
        data: { provider: 'kakao', maskedEmail: 'bea***@example.com' },
      });
    await get(b, 'me/account').expect(200, {
      data: { provider: 'apple', maskedEmail: null },
    });
    await get(a, b.id + '/account').expect(404);
  });
  it('회원 조회의 인증, 없는 회원, 빈 목록과 잘못된 입력을 구분한다', async () => {
    const a = await member();
    for (const route of ['profile', 'followers', 'followings']) {
      await request(app.getHttpServer())
        .get('/api/users/' + a.id + '/' + route)
        .expect(401);
      await get(a, 'abc/' + route).expect(400);
      await get(a, randomUUID() + '/' + route).expect(404);
    }
    await request(app.getHttpServer()).get('/api/users/me/account').expect(401);
    for (const dir of ['followers', 'followings']) {
      const route = a.id + '/' + dir;
      await get(a, route).expect(200, {
        data: [],
        pagination: { nextCursor: null },
      });
      for (const q of [
        'limit=0',
        'limit=51',
        'limit=-1',
        'limit=1.5',
        'limit=2&limit=3',
        'cursor=',
        'cursor=junk',
        'extra=1',
      ])
        await get(a, route + '?' + q).expect(400);
    }
  });
  it.each([19, 20, 21, 50, 51])(
    '팔로워 %i명, 같은 시각과 마이크로초 차이에서도 누락 없이 조회한다',
    async (n) => {
      const a = await member(),
        b = await member();
      const ids = Array.from({ length: n }, () => randomUUID())
        .sort()
        .reverse();
      await db.query('insert into users(id) select unnest($1::uuid[])', [ids]);
      await db.query(
        `insert into user_follows(follower_id,followee_id,created_at)
 select id,$1,'2026-01-01 00:00:00.000001Z'::timestamptz + case when id=$3 then interval '1 microsecond' else interval '0' end
 from unnest($2::uuid[]) id`,
        [a.id, ids, ids[n - 1]],
      );
      const expected = [ids[n - 1], ...ids.slice(0, -1)];
      const route = a.id + '/followers';
      const first = (await get(a, route).expect(200)).body;
      expect(first.data).toHaveLength(Math.min(20, n));
      expect(!!first.pagination.nextCursor).toBe(n > 20);
      const page = (await get(a, route + '?limit=50').expect(200)).body;
      expect(page.data).toHaveLength(Math.min(50, n));
      expect(!!page.pagination.nextCursor).toBe(n > 50);
      const single = (await get(a, route + '?limit=1').expect(200)).body;
      const cursor = single.pagination.nextCursor;
      const next = (
        await get(a, route + '?limit=50&cursor=' + cursor).expect(200)
      ).body;
      expect(next.pagination.nextCursor).toBeNull();
      expect([...single.data, ...next.data].map((x) => x.userId)).toEqual(
        expected,
      );
      await get(a, b.id + '/followers?cursor=' + cursor).expect(400);
      await get(a, a.id + '/followings?cursor=' + cursor).expect(400);
    },
  );
  it('목록 첫 페이지 이후 관계가 추가되거나 커서 행이 사라져도 다음 페이지는 유지된다', async () => {
    const a = await member(),
      b = await member(),
      c = await member(),
      d = await member();
    await change('put', a, b.id).expect(204);
    await change('put', a, c.id).expect(204);
    const route = a.id + '/followings?limit=1';
    const first = (await get(a, route).expect(200)).body;
    expect(first.data[0].userId).toBe(c.id);
    await Promise.all([
      change('delete', a, c.id).expect(204),
      change('put', a, d.id).expect(204),
    ]);
    const next = (
      await get(a, route + '&cursor=' + first.pagination.nextCursor).expect(200)
    ).body;
    expect(next.data.map((x: { userId: string }) => x.userId)).toEqual([b.id]);
    expect(next.pagination.nextCursor).toBeNull();
  });
  it('팔로우와 해제를 동시에 반복해도 조회자 상태와 관계 수의 스냅샷이 일치한다', async () => {
    const a = await member(),
      b = await member();
    for (let i = 0; i < 5; i++) {
      const [, , ...reads] = await Promise.all([
        change('put', a, b.id).expect(204),
        change('delete', a, b.id).expect(204),
        ...Array.from({ length: 5 }, () =>
          get(a, b.id + '/profile').expect(200),
        ),
      ]);
      for (const {
        body: { data },
      } of reads)
        expect(data.followerCount).toBe(Number(data.viewer.isFollowing));
    }
    const actors = await Promise.all(
      Array.from({ length: 12 }, () => member()),
    );
    await Promise.all([
      change('delete', a, b.id).expect(204),
      ...actors.map((x) => change('put', x, b.id).expect(204)),
    ]);
    expect(
      (await get(b, 'me/profile').expect(200)).body.data.followerCount,
    ).toBe(12);
  });

  it('관계 목록은 대표 사진만 서명하고 소유자가 다른 키는 서명하지 않는다', async () => {
    const a = await member(),
      b = await member();
    await change('put', a, b.id).expect(204);
    const read = jest
      .spyOn(app.get(ObjectStoragePort), 'presignGet')
      .mockResolvedValue('https://test.invalid/signed');
    try {
      const key = (id: string) =>
        'users/' + id + '/profile/' + randomUUID() + '.jpg';
      const update = (keys: string[]) =>
        db.query('UPDATE users SET profile_image_object_keys=$1 WHERE id=$2', [
          keys,
          b.id,
        ]);
      const first = key(b.id);
      await update([first, key(b.id)]);
      const route = a.id + '/followings';
      const item = (await get(a, route).expect(200)).body.data[0];
      expect(item).toEqual({
        userId: b.id,
        nickname: null,
        profileImageUrl: 'https://test.invalid/signed',
        viewer: { isMe: false, isFollowing: true },
      });
      expect(read).toHaveBeenCalledWith(first, 300);
      await update([key(a.id)]);
      await get(a, route).expect(503);
      await get(a, b.id + '/profile').expect(503);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      read.mockRestore();
    }
  });
  it('커밋하지 않은 프로필 변경과 신규 게시글은 조회되지 않는다', async () => {
    const a = await member(),
      b = await member();
    const client = await app.get(Database).client.$client.connect();
    try {
      await client.query('BEGIN');
      await client.query("UPDATE users SET nickname='처음별명' WHERE id=$1", [
        b.id,
      ]);
      await client.query(
        'INSERT INTO posts(id,user_id) VALUES(gen_random_uuid(),$1)',
        [b.id],
      );
      const load = async () =>
        (await get(a, b.id + '/profile').expect(200)).body.data;
      expect(await load()).toMatchObject({ nickname: null, postCount: 0 });
      await client.query('COMMIT');
      expect(await load()).toMatchObject({
        nickname: '처음별명',
        postCount: 1,
      });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
