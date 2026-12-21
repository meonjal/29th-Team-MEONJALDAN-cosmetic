import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { postgresEnv, testDatabase } from './test-database';
import { adminFixture, loginAdminFixture } from './admin-fixture';
import { Database } from '../src/app/persistence.module';
import { createModuleApp } from '../src/app/http-app';
import { AdminApiModule } from '../src/app/admin-api.module';
import { measureAdminUsers } from './admin-user-load';
import { AdminAuthUseCase } from '../src/admin-auth/application';

describe('관리자 회원 조회', () => {
  const env = process.env;
  let pg: StartedPostgreSqlContainer,
    app: INestApplication,
    db: ReturnType<typeof testDatabase>,
    auth: Awaited<ReturnType<typeof adminFixture>>['headers'];
  const base = '/api/users';
  const get = (path = base) => request(app.getHttpServer()).get(path);
  const list = (query: object = {}) => get().set(auth).query(query).expect(200);
  const detail = (id: string) =>
    get(base + '/' + id)
      .set(auth)
      .expect(200);
  const ids = Array.from({ length: 6 }, () => randomUUID())
    .sort()
    .reverse();
  const [one, two, three, four, missing, other] = ids;
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(pg) };
    app = await createModuleApp(AdminApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    auth = (await adminFixture(app)).headers;
    await db.query(
      `INSERT INTO users(id,nickname,email,name,phone_number)
 SELECT id,nick,'lipsecret@example.com','비공개','01000000000' FROM unnest($1::uuid[],$2::text[]) x(id,nick)`,
      [
        ids,
        [
          'Lip01',
          'lip02',
          'LIP03',
          '가나다라마바사아자차카타',
          null,
          'unknown',
        ],
      ],
    );
    await db.query(
      `INSERT INTO social_accounts(user_id,provider,subject) SELECT id,case when id=$1 then 'apple' else 'kakao' end,'secret'||id FROM users WHERE id=ANY($2::uuid[])`,
      [one, ids.slice(0, 4)],
    );
    await db.query(
      `INSERT INTO user_consents(user_id,accepted_at,policy_version,terms_accepted,privacy_accepted,marketing_opt_in)
 SELECT id,at_time,'v1',true,true,false FROM unnest($1::uuid[],$2::timestamptz[]) t(id,at_time)`,
      [
        ids.slice(0, 4),
        [
          '2024-03-01T00:00:00+09',
          '2024-02-29T23:59:59.999999+09',
          '2024-02-29T23:59:59.999999+09',
          '2024-02-29T00:00:00+09',
        ],
      ],
    );
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await pg?.stop();
  }, 30000);
  it('회원 쿠키, 세션 만료와 초기 비밀번호 변경 의무를 구분한다', async () => {
    await get().expect(401);
    await get(base + '/' + one)
      .set('Cookie', 'cosmetic_session=member')
      .expect(401);
    const loginId = randomUUID().replaceAll('-', '').slice(0, 16);
    const { temporaryPassword, admin } = await app
      .get(AdminAuthUseCase)
      .create(null, loginId, '임시운영자');
    const headers = await loginAdminFixture(app, loginId, temporaryPassword);
    await get().set(headers).expect(403);
    await db.query(
      "UPDATE admin_sessions SET expires_at=now()-interval '1 second' WHERE admin_id=$1",
      [admin.id],
    );
    await get().set(headers).expect(401);
  });
  it('한글 12자와 영문 부분 검색, 날짜와 제공자와 ID를 모두 결합한다', async () => {
    const page = await list({
      query: ' LIP ',
      joinedFrom: '2024-02-29',
      joinedTo: '2024-02-29',
      provider: 'kakao',
    });
    expect(page.headers['cache-control']).toBe('private, no-store');
    expect(page.body.data).toEqual(
      [two, three].map((userId, i) => ({
        userId,
        provider: 'kakao',
        nickname: ['lip02', 'LIP03'][i],
        joinedAt: '2024-02-29T14:59:59.999999Z',
      })),
    );
    expect(
      (await list({ query: '가나다라마바사아자차카타' })).body.data[0].userId,
    ).toBe(four);
    expect(
      (await list({ joinedFrom: '2024-02-29', joinedTo: '2024-02-29' })).body
        .data,
    ).toHaveLength(3);
    expect(
      (await list({ query: 'l', userId: one.toUpperCase(), provider: 'apple' }))
        .body.data,
    ).toHaveLength(1);
    for (const q of [
      { query: '%' },
      { query: '_' },
      { query: '\\' },
      { userId: one, provider: 'kakao' },
      { userId: randomUUID() },
      { userId: missing, joinedFrom: '2024-01-01' },
    ])
      expect((await list(q)).body).toEqual({
        data: [],
        pagination: { nextCursor: null },
      });
  });
  it('동일 시각과 가입 기록이 없는 행까지 중복 없이 순회한다', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const result = await list({ limit: 1, ...(cursor ? { cursor } : {}) });
      seen.push(result.body.data[0].userId);
      cursor = result.body.pagination.nextCursor;
      expect(seen.length).toBeLessThanOrEqual(ids.length);
    } while (cursor);
    expect(seen).toEqual(ids);
    const token = (await list({ query: ' Lip ', limit: 1 })).body.pagination
      .nextCursor;
    expect(
      (await list({ query: 'lip', limit: 50, cursor: token })).body.data,
    ).toHaveLength(2);
    await get()
      .set(auth)
      .query({ query: 'lip', provider: 'apple', cursor: token })
      .expect(400);
    expect((await list({ query: '   ' })).body.data).toHaveLength(6);
  });
  it('검색 경계가 사라져도 1마이크로초 차이의 다음 회원을 빠뜨리지 않는다', async () => {
    const [older, newer] = [randomUUID(), randomUUID()].sort().reverse();
    try {
      await db.query(
        "INSERT INTO users(id,nickname) VALUES ($1,'micro1'),($2,'micro2')",
        [older, newer],
      );
      await db.query(
        `INSERT INTO user_consents(user_id,accepted_at,policy_version,terms_accepted,privacy_accepted,marketing_opt_in) VALUES
        ($1,'2024-02-29T00:00:00.000001Z','v1',true,true,false),
        ($2,'2024-02-29T00:00:00.000002Z','v1',true,true,false)`,
        [older, newer],
      );
      const first = (await list({ query: 'micro', limit: 1 })).body;
      expect(first.data[0].userId).toBe(newer);
      await db.query("UPDATE users SET nickname='renamed' WHERE id=$1", [
        newer,
      ]);
      const next = (
        await list({ query: 'micro', cursor: first.pagination.nextCursor })
      ).body;
      expect(next.data.map((u: { userId: string }) => u.userId)).toEqual([
        older,
      ]);
      expect(next.pagination.nextCursor).toBeNull();
    } finally {
      await db.query(
        'DELETE FROM user_consents WHERE user_id=ANY($1::uuid[])',
        [[older, newer]],
      );
      await db.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [
        [older, newer],
      ]);
    }
  });
  it('잘못된 입력과 미등록 상세를 구분한다', async () => {
    for (const q of [
      { limit: 0 },
      { limit: 51 },
      { limit: '1.5' },
      { query: 'x'.repeat(13) },
      { query: '\0' },
      { query: ['a', 'b'] },
      { provider: 'other' },
      { joinedFrom: '2023-02-29' },
      { joinedFrom: '0000-01-01' },
      { joinedTo: '2024-04-31' },
      { joinedFrom: '2024-03-01', joinedTo: '2024-02-29' },
      { status: 'ACTIVE' },
      { cursor: 'broken' },
      { userId: 'bad' },
    ])
      await get().set(auth).query(q).expect(400);
    await get(base + '/bad')
      .set(auth)
      .expect(400);
    expect(
      (
        await get(base + '/' + randomUUID())
          .set(auth)
          .expect(404)
      ).body.error.code,
    ).toBe('USER_NOT_FOUND');
  });
  it('가입과 계정 기록이 누락된 회원도 조회하고 민감 필드는 제외한다', async () => {
    const result = await detail(missing);
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.body.data).toEqual({
      userId: missing,
      nickname: null,
      provider: null,
      joinedAt: null,
      maskedEmail: null,
      profilePhotoCount: 0,
      interests: [],
      preferredBrands: [],
      postCount: 0,
      commentCount: 0,
      followerCount: 0,
      followingCount: 0,
    });
  });
  it('프로필 선택 수와 관계없이 남아 있는 글과 댓글만 집계한다', async () => {
    await db.query(
      `UPDATE users SET profile_image_url='https://example.com/secret',additional_profile_image_urls=ARRAY['extra'],profile_image_object_keys=ARRAY['key'] WHERE id=$1`,
      [one],
    );
    await db.query(
      'INSERT INTO user_interests SELECT $1,id FROM interests LIMIT 2',
      [one],
    );
    await db.query(
      'INSERT INTO user_preferred_brands SELECT $1,id FROM brands LIMIT 2',
      [one],
    );
    await db.query(
      'INSERT INTO user_follows(follower_id,followee_id) VALUES ($1,$2),($3,$1),($4,$1)',
      [one, two, three, other],
    );
    const post = randomUUID(),
      deleted = randomUUID();
    await db.query(
      "INSERT INTO posts(id,user_id,content,deleted_at) VALUES ($1,$2,'글',null),($3,$2,null,now())",
      [post, one, deleted],
    );
    await db.query(
      "INSERT INTO post_comments(id,post_id,user_id,content,deleted_at) VALUES (gen_random_uuid(),$1,$2,'댓글',null),(gen_random_uuid(),$1,$2,null,now()),(gen_random_uuid(),$3,$2,'숨김',null)",
      [post, one, deleted],
    );
    const data = (await detail(one)).body.data;
    expect(data).toMatchObject({
      profilePhotoCount: 3,
      maskedEmail: 'lip***@example.com',
      postCount: 1,
      commentCount: 1,
      followingCount: 1,
      followerCount: 2,
    });
    expect(data.interests).toHaveLength(2);
    expect(data.preferredBrands).toHaveLength(2);
    expect(JSON.stringify(data)).not.toMatch(
      /secret|01000000000|비공개|ObjectKey|subject|https:/,
    );
  });
  it('가입과 닉네임 변경, 원글·댓글 삭제와 언팔로우 중 일관된 스냅샷만 반환한다', async () => {
    const client = await app.get(Database).client.$client.connect();
    const author = randomUUID(),
      post = randomUUID(),
      newId = randomUUID();
    try {
      await db.query("INSERT INTO users(id,nickname) VALUES ($1,'before')", [
        author,
      ]);
      await db.query(
        "INSERT INTO posts(id,user_id,content) VALUES ($1,$2,'동시성')",
        [post, author],
      );
      await db.query(
        "INSERT INTO post_comments(id,user_id,post_id,content) VALUES (gen_random_uuid(),$1,$2,'동시성')",
        [author, post],
      );
      await db.query(
        'INSERT INTO user_follows(follower_id,followee_id) VALUES($1,$2)',
        [author, two],
      );
      await client.query('BEGIN');
      await client.query(
        "INSERT INTO users(id,nickname) VALUES ($1,'newUser')",
        [newId],
      );
      await client.query(
        "INSERT INTO user_consents(user_id,policy_version,terms_accepted,privacy_accepted,marketing_opt_in) VALUES ($1,'v1',true,true,false)",
        [newId],
      );
      await client.query(
        "INSERT INTO social_accounts(user_id,provider,subject) VALUES ($1,'apple','newUser')",
        [newId],
      );
      await client.query("UPDATE users SET nickname='after' WHERE id=$1", [
        author,
      ]);
      await client.query(
        'UPDATE posts SET deleted_at=now(),content=null WHERE id=$1',
        [post],
      );
      await client.query(
        'UPDATE post_comments SET deleted_at=now(),content=null,version=version+1 WHERE post_id=$1',
        [post],
      );
      await client.query('DELETE FROM user_follows WHERE follower_id=$1', [
        author,
      ]);
      const read = async () => {
        const { nickname, postCount, commentCount, followingCount } = (
          await detail(author)
        ).body.data;
        return [nickname, postCount, commentCount, followingCount];
      };
      const before = ['before', 1, 1, 1],
        after = ['after', 0, 0, 0];
      expect(await read()).toEqual(before);
      expect((await list({ userId: newId })).body.data).toEqual([]);
      const concurrent = Promise.all(Array.from({ length: 8 }, read));
      await client.query('COMMIT');
      for (const row of await concurrent)
        expect([before, after]).toContainEqual(row);
      expect(await read()).toEqual(after);
      expect((await list({ userId: newId })).body.data).toEqual([
        expect.objectContaining({
          nickname: 'newUser',
          provider: 'apple',
          joinedAt: expect.any(String),
        }),
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }, 30000);
  if (process.env.ADMIN_USER_LOAD === '1')
    it(
      '회원 10만 명과 편중된 활동 데이터에서 조회를 측정한다',
      () => measureAdminUsers(app, auth),
      240000,
    );
});
