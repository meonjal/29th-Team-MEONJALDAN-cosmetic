import { ProfilePhotoCleanup } from '../src/user/application/profile-photo-cleanup';
import { ObjectStoragePort } from '../src/storage/application';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { exportJWK, generateKeyPair, jwtVerify, SignJWT } from 'jose';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createApp } from '../src/app/create-app';

describe('POST /api/users/social-login', () => {
  const existingUserId = randomUUID();
  const env = process.env;
  const originalFetch = globalThis.fetch;
  const secret = randomBytes(32).toString('hex');
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: DataSource;
  let keys: Awaited<ReturnType<typeof generateKeyPair>>;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env = {
      ...env,
      DATABASE_URL: postgres.getConnectionUri(),
      KAKAO_CLIENT_ID: 'kakao-app',
      APPLE_CLIENT_ID: 'apple-app',
      ACCESS_TOKEN_SECRET: secret,
    };
    app = await createApp({ logger: false });
    await app.init();
    db = app.get(DataSource);
    const changes = join(__dirname, '../db/changes');
    for (const file of readdirSync(changes)
      .filter((name) => name.endsWith('.sql'))
      .sort()) {
      if (file === '2026-12-12_04_social_accounts.sql') {
        await db.query(
          "INSERT INTO users(id,provider,subject,nickname) VALUES ($1,'apple','legacy','기존회원')",
          [existingUserId],
        );
      }
      await db.query(readFileSync(join(changes, file), 'utf8'));
    }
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
      if (String(url) === 'https://kapi.kakao.com/v1/oidc/userinfo') {
        const token = new Headers(options?.headers).get('authorization');
        return Response.json({
          sub: token === 'Bearer valid' ? '123' : 'other',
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
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuedAt()
      .sign(key);
    return { provider, rawNonce, idToken };
  }

  function login(body: object) {
    return request(app.getHttpServer())
      .post('/api/users/social-login')
      .send(body);
  }

  it('프로필 사진 순서와 대표 사진을 유지하고 전체 교체와 삭제를 지원한다', async () => {
    const http = request(app.getHttpServer());
    const {
      body: { data: me },
    } = await login(await loginBody('apple', 'gallery-owner')).expect(200);
    const bearer = 'Bearer ' + me.accessToken,
      path = '/api/users/me/profile';
    const {
      body: { data: interests },
    } = await http.get('/api/interests').expect(200);
    const form = { nickname: '갤러리', interestIds: [interests[0].id] };
    const put = (fields: object) =>
      http
        .put(path)
        .set('Authorization', bearer)
        .send({ ...form, ...fields });
    const check = async (urls: string[]) => {
      const {
        body: { data: body },
      } = await http.get(path).set('Authorization', bearer).expect(200);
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
        body: { data: me },
      } = await login(await loginBody('apple', 'owned-photos')).expect(200);
    const {
      body: { data: interests },
    } = await http.get('/api/interests').expect(200);
    const bearer = 'Bearer ' + me.accessToken,
      path = '/api/users/me/profile',
      form = { nickname: '사진순서', interestIds: [interests[0].id] };
    const put = (fields: object) =>
      http
        .put(path)
        .set('Authorization', bearer)
        .send({ ...form, ...fields });
    const get = () => http.get(path).set('Authorization', bearer).expect(200);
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
        'UPDATE retired_profile_photos SET next_attempt_at=now() WHERE object_key=$1',
        [failed],
      );
      await app.get(ProfilePhotoCleanup).process([failed]);
      expect(del.mock.calls.filter(([key]) => key === failed)).toHaveLength(2);
      await db.query(
        "UPDATE retired_profile_photos SET retired_at=now()-interval '7 minutes', next_attempt_at=now() WHERE object_key=$1",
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
      body: { data: me },
    } = await login(await loginBody('apple', 'profile-owner')).expect(200);
    const {
      body: { data: other },
    } = await login(await loginBody('apple', 'profile-other')).expect(200);
    const bearer = 'Bearer ' + me.accessToken;
    const mine = '/api/users/me/interests',
      profile = '/api/users/me/profile';
    const put = (body: object) =>
      http.put(profile).set('Authorization', bearer).send(body);
    const form = {
      nickname: '오늘의립',
      profileImageUrl: 'https://example.org/me.jpg',
      interestIds: [eye.id, lip.id],
    };
    await http.get(mine).expect(401);
    await http.get(profile).expect(401);
    await http.put(profile).send(form).expect(401);
    await http.get(mine).set('Authorization', 'Bearer invalid').expect(401);
    await http.get(mine).set('Authorization', bearer).expect(200, { data: [] });
    const {
      body: { data: brands },
    } = await http.get('/api/brands').expect(200);
    expect(brands).toHaveLength(16);
    const [peach, lumi] = brands;
    await put({ ...form, preferredBrandIds: [lumi.id, peach.id] }).expect(204);
    await put(form).expect(204);
    await http
      .get(profile)
      .set('Authorization', bearer)
      .expect('Cache-Control', 'private, no-store')
      .expect(200, {
        data: {
          nickname: form.nickname,
          profileImageUrl: form.profileImageUrl,
          profileImageUrls: [form.profileImageUrl],
          profileImageObjectKeys: [],
          interests: [lip, eye],
          preferredBrands: [peach, lumi],
        },
      });
    await http
      .get(profile)
      .set('Authorization', 'Bearer ' + other.accessToken)
      .expect(200, {
        data: {
          nickname: null,
          profileImageUrl: null,
          profileImageUrls: [],
          profileImageObjectKeys: [],
          interests: [],
          preferredBrands: [],
        },
      });
    await http
      .get(mine)
      .set('Authorization', bearer)
      .expect(200, { data: [lip, eye] });
    await http
      .get(mine)
      .set('Authorization', 'Bearer ' + other.accessToken)
      .expect(200, { data: [] });
    await db.query('DELETE FROM users WHERE id=$1', [other.userId]);
    await http
      .get(profile)
      .set('Authorization', 'Bearer ' + other.accessToken)
      .expect(404);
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
    await put({
      ...form,
      interestIds: [lip.id, 'c8f49833-be0e-41fb-87a7-4b25af44f406'],
    }).expect(400);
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
      .set('Authorization', bearer)
      .expect(200, { data: [base] });

    const adminKey = randomBytes(32).toString('hex');
    process.env.ADMIN_API_KEY = adminKey;
    await http
      .delete('/api/admin/brands/' + peach.id)
      .set('X-Admin-Api-Key', adminKey)
      .expect(409, {
        error: {
          code: 'BRAND_IN_USE',
          message: '사용자가 선택한 브랜드는 삭제할 수 없습니다.',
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
    const getProfile = () => http.get(profile).set('Authorization', bearer);
    expect((await getProfile().expect(200)).body.data).toEqual({
      nickname: replacement.nickname,
      profileImageUrl: replacement.profileImageUrl,
      profileImageUrls: [replacement.profileImageUrl],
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
      .delete('/api/admin/interests/' + base.id)
      .set('X-Admin-Api-Key', adminKey)
      .expect(409);
    await http
      .get(mine)
      .set('Authorization', bearer)
      .expect(200, { data: [base] });

    await Promise.all([put(form).expect(204), put(replacement).expect(204)]);
    const [row] = await db.query('SELECT nickname FROM users WHERE id=$1', [
      me.userId,
    ]);
    await http
      .get(mine)
      .set('Authorization', bearer)
      .expect(200, {
        data: row.nickname === form.nickname ? [lip, eye] : [base],
      });
  });

  it('마이그레이션 이전 회원이 같은 ID와 기존 프로필로 로그인한다', async () => {
    const {
      body: { data: body },
    } = await login(await loginBody('apple', 'legacy')).expect(200);
    expect(body.userId).toBe(existingUserId);
    const profile = await request(app.getHttpServer())
      .get('/api/users/me/profile')
      .set('Authorization', 'Bearer ' + body.accessToken)
      .expect(200);
    expect(profile.body.data.nickname).toBe('기존회원');
  });

  it('최초 Apple 이름을 보존하고 재로그인 시 같은 계정에 서비스 JWT를 발급한다', async () => {
    const body = await loginBody('apple', '123');
    const first = await login({ ...body, appleName: '사과' })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    const second = await login(await loginBody('apple', '123')).expect(200);
    expect(second.body.data.userId).toEqual(first.body.data.userId);
    const { payload } = await jwtVerify(
      second.body.data.accessToken,
      Buffer.from(secret),
      {
        issuer: 'cosmetic-api',
        audience: 'cosmetic-user',
        algorithms: ['HS256'],
      },
    );
    expect(payload.sub).toBe(first.body.data.userId);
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
      body: { data: result },
    } = await login({
      ...body,
      kakaoAccessToken: 'valid',
    }).expect(200);
    await request(app.getHttpServer())
      .get('/api/users/me/profile')
      .set('Authorization', 'Bearer ' + result.accessToken)
      .expect(200, {
        data: {
          nickname: null,
          profileImageUrl: 'https://example.org/profile.png',
          profileImageUrls: ['https://example.org/profile.png'],
          profileImageObjectKeys: [],
          interests: [],
          preferredBrands: [],
        },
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
      new Set(
        results.filter((r) => r.status === 200).map((r) => r.body.data.userId),
      ).size,
    ).toBe(1);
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

  it('서명 키가 없으면 가입을 롤백하고 설정 복구 후 재시도할 수 있다', async () => {
    const body = await loginBody('apple', 'retry');
    const counts = () =>
      db.query(
        'SELECT (SELECT count(*) FROM users) AS profiles,(SELECT count(*) FROM social_accounts) AS accounts,(SELECT count(*) FROM social_login_nonces) AS nonces',
      );
    const before = await counts();
    delete process.env.ACCESS_TOKEN_SECRET;
    try {
      await login(body).expect(503);
      expect(await counts()).toEqual(before);
      expect(
        await db.query(
          "SELECT user_id FROM social_accounts WHERE subject='retry'",
        ),
      ).toEqual([]);
    } finally {
      process.env.ACCESS_TOKEN_SECRET = secret;
    }
    await login(body).expect(200);
  });
});
