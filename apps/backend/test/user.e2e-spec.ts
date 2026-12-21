import { adminFixture } from './admin-fixture';
import { ProfilePhotoCleanup } from '../src/user/application/profile-photo-cleanup';
import {
  ObjectStoragePort,
  StorageUnavailable,
} from '../src/storage/application';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { postgresEnv, testDatabase } from './test-database';
import { createApp } from '../src/app/create-app';

describe('POST /api/users/social-login', () => {
  const consent = {
    policyVersion: 'v1',
    termsAccepted: true,
    privacyAccepted: true,
  };
  const env = process.env;
  const origin = 'https://cosmetic.example';
  const exchange = jest.fn(async (body: URLSearchParams) => {
    const code = body.get('code');
    if (!code || code === 'denied') return new Response(null, { status: 400 });
    const { idToken } = await loginBody('kakao', 'web-account', {
      nonce: code,
    });
    return Response.json({ id_token: idToken, access_token: 'web-access' });
  });
  const originalFetch = globalThis.fetch;
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: ReturnType<typeof testDatabase>;
  let keys: Awaited<ReturnType<typeof generateKeyPair>>;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = {
      ...env,
      ...postgresEnv(postgres),
      KAKAO_CLIENT_ID: 'kakao-app',
      KAKAO_CLIENT_SECRET: 'test-secret',
      KAKAO_REDIRECT_URI: origin + '/callback',
      APPLE_CLIENT_ID: 'apple-app',
    };
    app = await createApp({ logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    keys = await generateKeyPair('RS256');
    const jwk = await exportJWK(keys.publicKey);
    globalThis.fetch = async (url, options) => {
      if (
        [
          'https://kauth.kakao.com/.well-known/jwks.json',
          'https://appleid.apple.com/auth/keys',
        ].includes(String(url))
      ) {
        return Response.json({ keys: [{ ...jwk, kid: 'test', alg: 'RS256' }] });
      }
      if (
        String(url) === 'https://kauth.kakao.com/oauth/token' &&
        options?.body instanceof URLSearchParams
      )
        return exchange(options.body);
      if (String(url) === 'https://kapi.kakao.com/v1/oidc/userinfo') {
        const token = new Headers(options?.headers).get('authorization');
        return Response.json({
          sub:
            token === 'Bearer web-access'
              ? 'web-account'
              : token === 'Bearer valid'
                ? '123'
                : 'other',
          name: '카카오',
          phone_number: '+821012345678',
          picture: 'https://example.org/profile.png',
        });
      }
      throw new Error('예상하지 않은 네트워크 호출');
    };
  }, 120000);

  afterAll(async () => {
    globalThis.fetch = originalFetch;
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  async function loginBody(
    provider: 'apple' | 'kakao',
    subject: string,
    claims: Record<string, unknown> = {},
    key = keys.privateKey,
  ) {
    const rawNonce = randomBytes(32).toString('hex');
    const idToken = await new SignJWT({
      nonce: createHash('sha256').update(rawNonce).digest('hex'),
      email: 'user@example.org',
      sub: subject,
      aud: provider + '-app',
      iss:
        provider === 'kakao'
          ? 'https://kauth.kakao.com'
          : 'https://appleid.apple.com',
      exp: Math.floor(Date.now() / 1000) + 300,
      iat: Math.floor(Date.now() / 1000),
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .sign(key);
    return { provider, rawNonce, idToken, signupConsent: consent };
  }

  function sessionHeaders(headers: Record<string, unknown>) {
    const cookie = headers['set-cookie'];
    if (!Array.isArray(cookie) || typeof cookie[0] !== 'string')
      throw Error('세션 쿠키가 필요합니다.');
    return { Cookie: cookie[0].split(';')[0], 'X-CSRF-Protection': '1' };
  }

  function login(body: object) {
    return request(app.getHttpServer())
      .post('/api/users/social-login')
      .set('X-CSRF-Protection', '1')
      .send(body);
  }

  describe('카카오 웹 로그인', () => {
    function start(form = {}, from = origin) {
      return request(app.getHttpServer())
        .post('/api/auth/kakao')
        .set('Origin', from)
        .type('form')
        .send(form);
    }

    async function begin(form = {}) {
      const { headers } = await start(form)
        .expect(303)
        .expect('Cache-Control', 'no-store');
      const auth = new URL(headers.location);
      expect(auth.origin + auth.pathname).toBe(
        'https://kauth.kakao.com/oauth/authorize',
      );
      expect(auth.searchParams.get('redirect_uri')).toBe(origin + '/callback');
      expect(auth.searchParams.has('client_secret')).toBe(false);
      const flow = headers['set-cookie'][0];
      expect(flow).toContain(
        'Path=/callback; HttpOnly; SameSite=Lax; Max-Age=600; Secure',
      );
      const cookie = flow.split(';')[0];
      const code = auth.searchParams.get('nonce');
      const state = auth.searchParams.get('state');
      return (params = {}, value = cookie) =>
        request(app.getHttpServer())
          .get('/api/auth/kakao/callback')
          .set('Cookie', value)
          .query({ code, state, ...params })
          .expect(303)
          .expect('Referrer-Policy', 'no-referrer');
    }

    it('카카오 시크릿 누락 시 웹 로그인만 사용할 수 없다', async () => {
      const configured = process.env;
      process.env = { ...configured, KAKAO_CLIENT_SECRET: '' };
      try {
        await start().expect(503);
        await login(await loginBody('kakao', 'direct-login')).expect(200);
      } finally {
        process.env = configured;
      }
    });

    it('다른 출처 및 필수 동의 누락을 거절한다', async () => {
      await start({}, 'https://untrusted.example').expect(403);
      await start({ signup: 'v1', terms: 'on' }).expect(400);
    });

    it('state 오류, 쿠키 누락, 만료, 취소 시 코드 교환 없이 쿠키를 지운다', async () => {
      const callback = await begin();
      exchange.mockClear();
      const failed = origin + '/?login=failed';
      await callback({ state: '0'.repeat(64) }).expect('Location', failed);
      await callback({}, '').expect('Location', failed);
      await callback({ error: 'access_denied' }).expect('Location', failed);
      const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 601000);
      try {
        const { headers } = await callback().expect('Location', failed);
        expect(headers['set-cookie']).toHaveLength(1);
        expect(headers['set-cookie'][0]).toContain('Max-Age=0');
      } finally {
        now.mockRestore();
      }
      expect(exchange).not.toHaveBeenCalled();
    });

    it('교환 실패와 nonce 불일치 시 세션을 발급하지 않는다', async () => {
      for (const code of ['denied', 'wrong-nonce']) {
        const callback = await begin();
        const { headers } = await callback({ code }).expect(
          'Location',
          origin + '/?login=failed',
        );
        expect(headers['set-cookie']).toHaveLength(1);
      }
    });

    it('신규 동의, 가입, 재로그인에 기존 세션과 동의 정책을 적용한다', async () => {
      const first = await begin();
      await first().expect('Location', origin + '/?login=signup');
      const signup = await begin({ signup: 'v1', terms: 'on', privacy: 'on' });
      const { headers } = await signup().expect('Location', origin + '/');
      const body = exchange.mock.calls.at(-1)?.[0];
      if (!body) throw Error('인가 코드 교환 요청이 필요합니다.');
      expect(Object.fromEntries(body)).toMatchObject({
        client_id: 'kakao-app',
        client_secret: 'test-secret',
        grant_type: 'authorization_code',
        redirect_uri: origin + '/callback',
      });
      if (!Array.isArray(headers['set-cookie']))
        throw Error('쿠키 배열이 필요합니다.');
      expect(headers['set-cookie']).toHaveLength(2);
      expect(headers['set-cookie'].join(';')).not.toContain('web-access');
      const session = headers['set-cookie'][1];
      expect(session).toMatch(/^cosmetic_session=[a-f0-9]{64};/);
      await request(app.getHttpServer())
        .get('/api/users/me/profile')
        .set('Cookie', session.split(';')[0])
        .expect(200);
      expect(
        await db.query(
          "SELECT marketing_opt_in FROM user_consents JOIN social_accounts USING (user_id) WHERE subject='web-account'",
        ),
      ).toEqual([{ marketing_opt_in: false }]);
      await signup().expect('Location', origin + '/?login=failed');
      const returning = await begin();
      await returning().expect('Location', origin + '/');
    });
  });

  it('영문 대소문자만 다른 별명을 동시에 저장하면 한 명만 성공하고 다른 프로필은 유지된다', async () => {
    const http = request(app.getHttpServer());
    const path = '/api/users/me/profile';
    const {
      body: { data: interests },
    } = await http.get('/api/interests').expect(200);
    const members = await Promise.all(
      ['first', 'second'].map(async (key) => {
        const { headers } = await login(
          await loginBody('apple', 'nickname-' + key),
        ).expect(200);
        const auth = sessionHeaders(headers);
        const save = (nickname: string, index = 0) =>
          http
            .put(path)
            .set(auth)
            .send({
              nickname,
              profileImageUrls: [`https://example.org/${index}.jpg`],
              interestIds: [interests[index].id],
            });
        await save(key).expect(204);
        return { save, auth, key };
      }),
    );
    const results = await Promise.all([
      members[0].save('뷰티Look', 1),
      members[1].save('뷰티look', 1),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
    const loser = results.findIndex((r) => r.status === 409);
    expect(results[loser].body.error).toMatchObject({
      code: 'PROFILE_NICKNAME_TAKEN',
      fields: { nickname: [expect.any(String)] },
    });
    const { body } = await http.get(path).set(members[loser].auth).expect(200);
    expect(body.data).toMatchObject({
      nickname: members[loser].key,
      profileImageUrls: ['https://example.org/0.jpg'],
      interests: [{ id: interests[0].id }],
    });
    const winner = members[1 - loser];
    await winner.save('뷰티LOOK').expect(204);
    const updated = await http.get(path).set(winner.auth).expect(200);
    expect(updated.body.data.nickname).toBe('뷰티LOOK');
    await winner.save('뷰티LOOK').expect(204);
    await members[loser].save('뷰티LOOK').expect(409);
    await winner.save('새별명').expect(204);
    await members[loser].save('뷰티LOOK').expect(204);
  });

  it('프로필 사진 순서와 대표 사진을 유지하고 전체 교체와 삭제를 지원한다', async () => {
    const http = request(app.getHttpServer());
    const { headers: loginHeaders } = await login(
      await loginBody('apple', 'gallery-owner'),
    ).expect(200);
    const authentication = sessionHeaders(loginHeaders),
      path = '/api/users/me/profile';
    const {
      body: { data: interests },
    } = await http.get('/api/interests').expect(200);
    const form = { nickname: '갤러리', interestIds: [interests[0].id] };
    const put = (fields: object) =>
      http
        .put(path)
        .set(authentication)
        .send({ ...form, ...fields });
    const check = async (urls: string[]) => {
      const {
        body: { data: body },
      } = await http.get(path).set(authentication).expect(200);
      expect(body.profileImageUrls).toEqual(urls);
      expect(body.profileImageUrl).toBe(urls[0] ?? null);
    };
    const urls = [3, 1, 4, 5, 2].map(
      (i) => 'https://example.org/' + i + '.jpg',
    );
    await put({ profileImageUrls: urls }).expect(204);
    await check(urls);
    for (const fields of [
      { profileImageUrls: [...urls, urls[0]] },
      { profileImageUrls: [urls[0], 'bad'] },
      { profileImageUrls: null },
      { profileImageUrls: urls, profileImageUrl: urls[0] },
      {},
    ]) {
      await put(fields).expect(400);
    }
    await put({
      profileImageUrls: [],
      interestIds: ['03dfbbf6-45dc-4065-bea9-8729aa202e62'],
    }).expect(400);
    await check(urls);
    const pair = [urls[4], urls[1]];
    await put({ profileImageUrls: pair }).expect(204);
    await check(pair);
    await put({ profileImageUrl: urls[0] }).expect(204);
    await check([urls[0], pair[1]]);
    await put({ profileImageUrls: [] }).expect(204);
    await check([]);
  });

  it('본인이 올린 사진 키를 순서대로 저장하고 매 조회 시 읽기 URL을 발급한다', async () => {
    const http = request(app.getHttpServer()),
      {
        headers: loginHeaders,
        body: { data: me },
      } = await login(await loginBody('apple', 'owned-photos')).expect(200);
    const {
      body: { data: interests },
    } = await http.get('/api/interests').expect(200);
    const authentication = sessionHeaders(loginHeaders),
      path = '/api/users/me/profile',
      form = { nickname: '사진순서', interestIds: [interests[0].id] };
    const put = (fields: object) =>
      http
        .put(path)
        .set(authentication)
        .send({ ...form, ...fields });
    const get = () => http.get(path).set(authentication).expect(200);
    const keys = Array.from(
      { length: 5 },
      () => `users/${me.userId}/profile/${randomUUID()}.jpg`,
    );
    const store = app.get(ObjectStoragePort),
      exists = jest
        .spyOn(store, 'exists')
        .mockImplementation(async (key) => keys.includes(key));
    const del = jest.spyOn(store, 'deleteObject').mockResolvedValue(undefined);
    let seq = 0;
    const read = jest
      .spyOn(store, 'presignGet')
      .mockImplementation(
        async (key) => 'https://test.invalid/' + key + '?v=' + ++seq,
      );
    try {
      for (const invalid of [
        [...keys, keys[0]],
        [keys[0], keys[0]],
        [keys[0].replace(me.userId, randomUUID())],
        ['invalid'],
      ]) {
        await put({ profileImageObjectKeys: invalid }).expect(400);
      }
      expect(exists).not.toHaveBeenCalled();
      await put({ profileImageObjectKeys: keys }).expect(204);
      const snapshot = (await get()).body.data;
      expect(snapshot.profileImageObjectKeys).toEqual(keys);
      const { headers: visitor } = await login(
        await loginBody('apple', 'profile-viewer'),
      ).expect(200);
      const view = () =>
        http
          .get('/api/users/' + me.userId.toUpperCase() + '/profile')
          .set(sessionHeaders(visitor));
      const publicData = (await view().expect(200)).body.data;
      expect(publicData).not.toHaveProperty('profileImageObjectKeys');
      expect(publicData.profileImageUrls).toHaveLength(5);
      expect(publicData.profileImageUrl).toBe(publicData.profileImageUrls[0]);
      read.mockRejectedValueOnce(new StorageUnavailable());
      await view().expect(503);

      expect(snapshot.profileImageUrl).toBe(snapshot.profileImageUrls[0]);
      expect(
        snapshot.profileImageUrls.map((v: string) =>
          new URL(v).pathname.slice(1),
        ),
      ).toEqual(keys);
      expect((await get()).body.data.profileImageUrls).not.toEqual(
        snapshot.profileImageUrls,
      );
      await put({
        profileImageObjectKeys: [
          `users/${me.userId}/profile/${randomUUID()}.jpg`,
        ],
      }).expect(400);
      expect((await get()).body.data.profileImageObjectKeys).toEqual(keys);
      await put({ profileImageObjectKeys: [...keys].reverse() }).expect(204);
      await put({ profileImageObjectKeys: keys }).expect(204);
      await put({
        profileImageObjectKeys: keys.slice(1),
        interestIds: [randomUUID()],
      }).expect(400);
      expect(del).not.toHaveBeenCalled();
      await put({ profileImageUrl: 'https://example.org/cover.jpg' }).expect(
        204,
      );
      expect(del.mock.calls).toEqual([[keys[0]]]);
      expect((await get()).body.data.profileImageObjectKeys).toEqual(
        keys.slice(1),
      );
      await put({ profileImageObjectKeys: keys }).expect(400);
      del.mockRejectedValueOnce(new Error('temporary'));
      await put({ profileImageObjectKeys: [] }).expect(204);
      expect((await get()).body.data.profileImageUrls).toEqual([]);
      const failed = del.mock.calls[1][0];
      await db.query(
        'UPDATE storage_object_deletions SET next_attempt_at=now() WHERE object_key=$1',
        [failed],
      );
      await app.get(ProfilePhotoCleanup).process([failed]);
      expect(del.mock.calls.filter(([key]) => key === failed)).toHaveLength(2);
      await db.query(
        "UPDATE storage_object_deletions SET retired_at=now()-interval '7 minutes', next_attempt_at=now() WHERE object_key=$1",
        [failed],
      );
      await app.get(ProfilePhotoCleanup).process([failed]);
      await app.get(ProfilePhotoCleanup).process([failed]);
      expect(del.mock.calls.filter(([key]) => key === failed)).toHaveLength(3);
    } finally {
      del.mockRestore();
      exists.mockRestore();
      read.mockRestore();
    }
  });
  it('프로필에서 선택하지 않아도 게시글에 연결된 주제는 삭제할 수 없다', async () => {
    const { headers } = await adminFixture(app);
    const userId = randomUUID(),
      postId = randomUUID(),
      topicId = randomUUID();
    await db.query('INSERT INTO users (id) VALUES ($1)', [userId]);
    await db.query('INSERT INTO posts (id,user_id) VALUES ($1,$2)', [
      postId,
      userId,
    ]);
    await db.query(
      "INSERT INTO interests (id,name,sort_order) VALUES ($1,'게시글 전용',100)",
      [topicId],
    );
    await db.query(
      'INSERT INTO post_topics (post_id,interest_id) VALUES ($1,$2)',
      [postId, topicId],
    );
    const url = '/api/interests/' + topicId;
    const http = request(app.getHttpServer());
    const rejected = await http.delete(url).set(headers).expect(409);
    expect(rejected.body.error.code).toBe('INTEREST_IN_USE');
    await db.removeParent('posts', postId);
    await http.delete(url).set(headers).expect(204);
  });
  it('공개 목록에서 선택한 항목과 프로필을 교체하고 본인 선택만 조회한다', async () => {
    const http = request(app.getHttpServer());
    const all = await http.get('/api/interests').expect(200);
    const [lip, eye, base] = all.body.data;
    expect(all.body.data.map((i: { name: string }) => i.name)).toEqual([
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
    const {
      headers: loginHeaders,
      body: { data: me },
    } = await login(await loginBody('apple', 'profile-owner')).expect(200);
    const {
      headers: otherHeaders,
      body: { data: other },
    } = await login(await loginBody('apple', 'profile-other')).expect(200);
    const authentication = sessionHeaders(loginHeaders);
    const mine = '/api/users/me/interests',
      profile = '/api/users/me/profile';
    const put = (body: object) =>
      http.put(profile).set(authentication).send(body);
    const form = {
      nickname: '오늘의립',
      profileImageUrl: 'https://example.org/me.jpg',
      interestIds: [eye.id, lip.id],
    };
    await http.get(mine).expect(401);
    await http.get(profile).expect(401);
    await http.put(profile).send(form).expect(401);
    await http.get(mine).set('Authorization', 'Bearer invalid').expect(401);
    await http.get(mine).set(authentication).expect(200, { data: [] });
    const {
      body: { data: brands },
    } = await http.get('/api/brands').expect(200);
    expect(brands).toHaveLength(16);
    const [peach, lumi] = brands;
    await put({ ...form, preferredBrandIds: [lumi.id, peach.id] }).expect(204);
    await put(form).expect(204);
    await http
      .get(profile)
      .set(authentication)
      .expect('Cache-Control', 'private, no-store')
      .expect(200, {
        data: {
          nickname: form.nickname,
          profileImageUrl: form.profileImageUrl,
          profileImageUrls: [form.profileImageUrl],
          userId: me.userId,
          postCount: 0,
          followerCount: 0,
          followingCount: 0,
          profileImageObjectKeys: [],
          interests: [lip, eye],
          preferredBrands: [peach, lumi],
        },
      });
    await http
      .get(profile)
      .set(sessionHeaders(otherHeaders))
      .expect(200, {
        data: {
          nickname: null,
          profileImageUrl: null,
          profileImageUrls: [],
          userId: other.userId,
          postCount: 0,
          followerCount: 0,
          followingCount: 0,
          profileImageObjectKeys: [],
          interests: [],
          preferredBrands: [],
        },
      });
    await http
      .get(mine)
      .set(authentication)
      .expect(200, { data: [lip, eye] });
    await http
      .get(mine)
      .set(sessionHeaders(otherHeaders))
      .expect(200, { data: [] });
    await db.removeParent('users', other.userId);
    await http.get(profile).set(sessionHeaders(otherHeaders)).expect(401);
    const replacement = {
      nickname: '두번째',
      profileImageUrl: 'https://example.org/new.jpg',
      interestIds: [base.id],
    };
    await put(replacement).expect(204);
    await put(replacement).expect(204);
    await put({ ...form, interestIds: [] }).expect(400);
    await put({ ...form, interestIds: [lip.id, lip.id] }).expect(400);
    await put({ ...form, userId: other.userId }).expect(400);
    await put({ nickname: form.nickname }).expect(400);
    const missing = randomUUID();
    for (const [field, interestIds] of [
      ['interestIds', [lip.id, missing]],
      ['preferredBrandIds', [lip.id]],
    ] as const) {
      const response = await put({
        ...form,
        interestIds,
        preferredBrandIds: [peach.id, missing],
      }).expect(400);
      expect(response.body.error).toMatchObject({
        code: 'PROFILE_INVALID',
        fields: { [field]: ['존재하지 않는 관심사 또는 브랜드입니다.'] },
      });
    }
    expect(
      await db.query(
        'SELECT nickname, profile_image_url FROM users WHERE id=$1',
        [me.userId],
      ),
    ).toEqual([
      {
        nickname: replacement.nickname,
        profile_image_url: replacement.profileImageUrl,
      },
    ]);
    await http
      .get(mine)
      .set(authentication)
      .expect(200, { data: [base] });

    const { headers: adminHeaders } = await adminFixture(app);
    await http
      .delete('/api/brands/' + peach.id)
      .set(adminHeaders)
      .expect(409, {
        error: {
          code: 'BRAND_IN_USE',
          message:
            '사용자가 선택했거나 상품이 등록된 브랜드는 삭제할 수 없습니다.',
        },
      });
    for (const ids of [
      null,
      [peach.id, peach.id.toUpperCase()],
      ['invalid'],
      ['c8f49833-be0e-41fb-87a7-4b25af44f406'],
    ]) {
      await put({ ...form, preferredBrandIds: ids }).expect(400);
    }
    const getProfile = () => http.get(profile).set(authentication);
    expect((await getProfile().expect(200)).body.data).toEqual({
      nickname: replacement.nickname,
      profileImageUrl: replacement.profileImageUrl,
      profileImageUrls: [replacement.profileImageUrl],
      userId: me.userId,
      postCount: 0,
      followerCount: 0,
      followingCount: 0,
      profileImageObjectKeys: [],
      interests: [base],
      preferredBrands: [peach, lumi],
    });
    await put({ ...replacement, preferredBrandIds: [lumi.id] }).expect(204);
    expect((await getProfile().expect(200)).body.data.preferredBrands).toEqual([
      lumi,
    ]);
    await put({ ...replacement, preferredBrandIds: [] }).expect(204);
    expect((await getProfile().expect(200)).body.data.preferredBrands).toEqual(
      [],
    );
    await http
      .delete('/api/interests/' + base.id)
      .set(adminHeaders)
      .expect(409);
    await http
      .get(mine)
      .set(authentication)
      .expect(200, { data: [base] });

    await Promise.all([put(form).expect(204), put(replacement).expect(204)]);
    const [row] = await db.query('SELECT nickname FROM users WHERE id=$1', [
      me.userId,
    ]);
    await http
      .get(mine)
      .set(authentication)
      .expect(200, {
        data: row.nickname === form.nickname ? [lip, eye] : [base],
      });
  });

  it.each(['kakao', 'apple'] as const)(
    '%s 최초 가입에서만 현재 약관과 필수 동의를 검증하고 선택을 한 번 저장한다',
    async (provider) => {
      const subject = 'consent-' + provider;
      const credentials = await loginBody(provider, subject);
      const accepted = {
        ...consent,
        ...(provider === 'apple' ? { marketingOptIn: true } : {}),
      };
      for (const [signupConsent, field] of [
        [undefined, 'signupConsent'],
        [{ ...consent, termsAccepted: false }, 'signupConsent.termsAccepted'],
        [
          { ...consent, privacyAccepted: false },
          'signupConsent.privacyAccepted',
        ],
        [{ ...consent, policyVersion: 'old' }, 'signupConsent.policyVersion'],
      ] as const) {
        const denied = await login({ ...credentials, signupConsent }).expect(
          400,
        );
        expect(denied.body.error.code).toBe('SIGNUP_CONSENT_REQUIRED');
        expect(Object.keys(denied.body.error.fields)).toContain(field);
      }
      for (const invalid of [
        { ...consent, termsAccepted: 'true' },
        { ...consent, marketingOptIn: null },
        { ...consent, acceptedAt: '2000-01-01' },
      ]) {
        const rejected = await login({
          ...credentials,
          signupConsent: invalid,
        }).expect(400);
        expect(rejected.body.error.code).toBe('VALIDATION_FAILED');
      }
      const result = await login({
        ...credentials,
        signupConsent: accepted,
      }).expect(200);
      const id = result.body.data.userId;
      const records = () =>
        db.query(
          'SELECT policy_version,terms_accepted,privacy_accepted,marketing_opt_in,accepted_at FROM user_consents WHERE user_id=$1',
          [id],
        );
      const settings = '/api/users/me/notification-settings';
      const http = request(app.getHttpServer());
      const defaults = {
        version: 1,
        inAppEnabled: true,
        postLikeEnabled: true,
        postCommentEnabled: true,
        newFollowerEnabled: true,
        followedUserPostEnabled: true,
      };
      await http
        .get(settings)
        .set(sessionHeaders(result.headers))
        .expect(200, { data: defaults });
      const changed = { ...defaults, version: 2, postLikeEnabled: false };
      await http
        .patch(settings)
        .set(sessionHeaders(result.headers))
        .send({ version: 1, postLikeEnabled: false })
        .expect(200, { data: changed });
      const initial = await records();
      expect(initial).toEqual([
        {
          policy_version: 'v1',
          terms_accepted: true,
          privacy_accepted: true,
          marketing_opt_in: provider === 'apple',
          accepted_at: expect.any(Date),
        },
      ]);
      for (const signupConsent of [
        undefined,
        { ...consent, marketingOptIn: provider !== 'apple' },
      ]) {
        const returning = await login({
          ...(await loginBody(provider, subject)),
          signupConsent,
        }).expect(200);
        expect(returning.body.data.userId).toBe(id);
        expect(await records()).toEqual(initial);
        await http
          .get(settings)
          .set(sessionHeaders(returning.headers))
          .expect(200, { data: changed });
      }
    },
  );

  it('최초 Apple 이름을 보존하고 재로그인 시 같은 계정에 새 세션을 발급한다', async () => {
    const body = await loginBody('apple', '123');
    const first = await login({ ...body, appleName: '사과' })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    const { headers: operator } = await adminFixture(app);
    const member = () =>
      request(app.getHttpServer())
        .get('/api/users/' + first.body.data.userId)
        .set(operator)
        .expect(200);
    const before = (await member()).body.data;
    expect(before.provider).toBe('apple');
    expect(before.joinedAt).toBeTruthy();
    const second = await login(await loginBody('apple', '123')).expect(200);
    expect((await member()).body.data.joinedAt).toBe(before.joinedAt);
    await request(app.getHttpServer())
      .get('/api/users')
      .set(sessionHeaders(second.headers))
      .expect(401);
    expect(second.body.data.userId).toEqual(first.body.data.userId);
    expect(second.body.data).not.toHaveProperty('accessToken');
    const auth = sessionHeaders(second.headers);
    expect(second.headers['set-cookie'][0]).toMatch(
      /; HttpOnly; SameSite=Lax; Max-Age=3600/,
    );
    const rawId = auth.Cookie.split('=')[1];
    const saved = await db.query(
      'SELECT token_hash FROM user_sessions WHERE user_id = $1',
      [second.body.data.userId],
    );
    expect(saved).toContainEqual({
      token_hash: createHash('sha256').update(rawId).digest('hex'),
    });
    expect(saved).not.toContainEqual({ token_hash: rawId });
    expect(auth.Cookie).not.toEqual(sessionHeaders(first.headers).Cookie);
    const http = request(app.getHttpServer());
    const profile = '/api/users/me/profile';
    const logout = '/api/users/logout';
    await http.post('/api/users/social-login').send(body).expect(403);
    await http.put(profile).set('Cookie', auth.Cookie).send({}).expect(403);
    await http.post(logout).set('Cookie', auth.Cookie).expect(403);
    await http.get(profile).set('Cookie', auth.Cookie).expect(200);
    await http
      .post(logout)
      .set(auth)
      .expect(204)
      .expect('Set-Cookie', /Max-Age=0/);
    await http.get(profile).set('Cookie', auth.Cookie).expect(401);
    await http.get(profile).set(sessionHeaders(first.headers)).expect(200);
    await db.query(
      'UPDATE user_sessions SET expires_at = CURRENT_TIMESTAMP WHERE user_id = $1',
      [first.body.data.userId],
    );
    await http.get(profile).set(sessionHeaders(first.headers)).expect(401);
    expect(second.body.data.expiresIn).toBe(3600);
    expect(
      await db.query(
        'SELECT name,email,phone_number,profile_image_url FROM users WHERE id=$1',
        [first.body.data.userId],
      ),
    ).toEqual([
      {
        name: '사과',
        email: 'user@example.org',
        phone_number: null,
        profile_image_url: null,
      },
    ]);
    await login(body).expect(401);
  });

  it('카카오의 동의 정보를 저장하고 다른 계정의 액세스 토큰을 거절한다', async () => {
    const body = await loginBody('kakao', '123');
    await login({ ...body, kakaoAccessToken: 'wrong' }).expect(401);
    const {
      headers: loginHeaders,
      body: { data: result },
    } = await login({
      ...body,
      kakaoAccessToken: 'valid',
    }).expect(200);
    await request(app.getHttpServer())
      .get('/api/users/me/profile')
      .set(sessionHeaders(loginHeaders))
      .expect(200, {
        data: {
          nickname: null,
          profileImageUrl: 'https://example.org/profile.png',
          profileImageUrls: ['https://example.org/profile.png'],
          userId: result.userId,
          postCount: 0,
          followerCount: 0,
          followingCount: 0,
          profileImageObjectKeys: [],
          interests: [],
          preferredBrands: [],
        },
      });
    await request(app.getHttpServer())
      .get('/api/users/me/account')
      .set(sessionHeaders(loginHeaders))
      .expect(200, {
        data: { provider: 'kakao', maskedEmail: 'use***@example.org' },
      });
    expect(
      await db.query(
        'SELECT provider,name,email,phone_number,profile_image_url FROM users JOIN social_accounts ON user_id=id WHERE id=$1',
        [result.userId],
      ),
    ).toEqual([
      {
        provider: 'kakao',
        name: '카카오',
        email: 'user@example.org',
        phone_number: '+821012345678',
        profile_image_url: 'https://example.org/profile.png',
      },
    ]);
  });

  it('동시 최초 로그인은 한 계정을 만들고 동일 nonce는 한 번만 소비한다', async () => {
    const first = await loginBody('apple', 'race');
    const second = await loginBody('apple', 'race');
    const results = await Promise.all([
      login(first),
      login(second),
      login(first),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 401]);
    expect(
      await db.query(
        "SELECT version::int FROM notification_settings JOIN social_accounts USING(user_id) WHERE subject='race'",
      ),
    ).toEqual([{ version: 1 }]);
    expect(
      new Set(
        results.filter((r) => r.status === 200).map((r) => r.body.data.userId),
      ).size,
    ).toBe(1);
  });

  it('카카오의 작은 발급 시차를 허용하고 만료·최대 나이·nonce 재사용은 거절한다', async () => {
    const now = Math.floor(Date.now() / 1000);
    const subject = 'kakao-clock-skew';
    const body = await loginBody('kakao', subject, { iat: now + 4 });
    await login(body).expect(200);
    await login(body).expect(401);
    for (const claims of [
      { iat: now + 30 },
      { iat: now - 601 },
      { exp: now - 1 },
      { nbf: now + 30 },
    ]) {
      await login(await loginBody('kakao', subject, claims)).expect(401);
    }
  });

  it('서명, issuer, audience, 만료, nonce 오류를 거절하고 임의 프로필 입력을 차단한다', async () => {
    const forged = await generateKeyPair('RS256');
    await login(
      await loginBody('apple', 'invalid', {}, forged.privateKey),
    ).expect(401);
    for (const claims of [
      { iss: 'https://invalid.example' },
      { aud: 'another-app' },
      { exp: 1 },
      { nonce: 'wrong' },
    ]) {
      await login(await loginBody('apple', 'invalid', claims)).expect(401);
    }
    const body = await loginBody('kakao', 'invalid');
    await login({ ...body, email: 'fake@example.org' }).expect(400);
    await login({ ...body, appleName: '임의' }).expect(400);
    await login({ ...body, provider: 'google' }).expect(400);
    expect(
      await db.query(
        "SELECT user_id FROM social_accounts WHERE subject='invalid'",
      ),
    ).toEqual([]);
  });

  it('알림 설정을 저장하지 못하면 가입을 취소하고 동일 인증으로 다시 가입한다', async () => {
    const body = await loginBody('apple', 'retry-settings');
    const counts = () =>
      db.query(
        'SELECT (SELECT count(*) FROM users) AS profiles,(SELECT count(*) FROM social_accounts) AS accounts,(SELECT count(*) FROM user_consents) AS consents,(SELECT count(*) FROM user_sessions) AS sessions',
      );
    const before = await counts();
    await db.query(
      'ALTER TABLE notification_settings RENAME TO unavailable_settings',
    );
    try {
      await login(body).expect(500);
      expect(await counts()).toEqual(before);
    } finally {
      await db.query(
        'ALTER TABLE unavailable_settings RENAME TO notification_settings',
      );
    }
    await login(body).expect(200);
  });
  it('세션 저장에 실패하면 가입을 롤백하고 복구 후 재시도할 수 있다', async () => {
    const body = await loginBody('apple', 'retry');
    const counts = () =>
      db.query(
        'SELECT (SELECT count(*) FROM users) AS profiles,(SELECT count(*) FROM social_accounts) AS accounts,(SELECT count(*) FROM social_login_nonces) AS nonces,(SELECT count(*) FROM user_consents) AS consents,(SELECT count(*) FROM notification_settings) AS settings',
      );
    const before = await counts();
    await db.query('ALTER TABLE user_sessions RENAME TO unavailable_sessions');
    try {
      await login(body).expect(500);
      expect(await counts()).toEqual(before);
      expect(
        await db.query(
          "SELECT user_id FROM social_accounts WHERE subject='retry'",
        ),
      ).toEqual([]);
    } finally {
      await db.query(
        'ALTER TABLE unavailable_sessions RENAME TO user_sessions',
      );
    }
    await login(body).expect(200);
  });
});
