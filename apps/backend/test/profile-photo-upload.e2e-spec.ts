import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app/create-app';
import { SessionPort } from '../src/auth/application/outbound/session.port';

describe.each(['r2', 's3'])('%s 업로드 URL', (provider) => {
  it('로그인한 세션의 지정된 사용자 키·헤더·만료 시간으로 PUT을 서명한다', async () => {
    const original = process.env;
    process.env = {
      ...original,
      AWS_ACCESS_KEY_ID: 'testing',
      AWS_SECRET_ACCESS_KEY: 'testing-secret',
      AWS_REGION: 'us-west-2',
      S3_BUCKET: 'cosmetic-test',
      R2_ACCOUNT_ID: '1'.repeat(32),
      R2_BUCKET: 'cosmetic-test',
      R2_ACCESS_KEY_ID: 'testing',
      R2_SECRET_ACCESS_KEY: 'testing-secret',
    };
    if (provider === 's3') process.env.STORAGE_PROVIDER = 's3';
    else delete process.env.STORAGE_PROVIDER;
    delete process.env.PGPASSWORD;
    delete process.env.PGPASSWORD_FILE;
    const app = await createApp({ logger: false });
    try {
      await app.init();
      const id = randomUUID(),
        session = randomBytes(32).toString('hex');
      jest
        .spyOn(app.get(SessionPort), 'findUser')
        .mockImplementation(async (key) => (key === session ? id : undefined));
      const auth = {
        Cookie: 'cosmetic_session=' + session,
        'X-CSRF-Protection': '1',
      };
      const post = () =>
        request(app.getHttpServer()).post('/api/storage/upload-urls');
      const body = { contentType: 'image/png', contentLength: 128 };
      await post().send(body).expect(401);
      await post()
        .set(auth)
        .send({ ...body, objectKey: 'my-key' })
        .expect(400);
      await post()
        .set(auth)
        .send({ ...body, contentLength: 0 })
        .expect(400);
      if (provider === 'r2') {
        delete process.env.R2_SECRET_ACCESS_KEY;
        await post().set(auth).send(body).expect(503);
        process.env.R2_SECRET_ACCESS_KEY = 'testing-secret';
      }
      const {
        body: { data: grant },
      } = await post()
        .set(auth)
        .send(body)
        .expect(200)
        .expect('Cache-Control', 'private, no-store');
      const url = new URL(grant.uploadUrl);
      expect(url.hostname).toBe(
        provider === 'r2'
          ? '1'.repeat(32) + '.r2.cloudflarestorage.com'
          : 'cosmetic-test.s3.us-west-2.amazonaws.com',
      );
      expect(grant.objectKey).toMatch(new RegExp('^users/' + id + '/profile/'));
      expect(url.pathname.endsWith('/' + grant.objectKey)).toBe(true);
      expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual(
        expect.arrayContaining(['host', 'content-type', 'content-length']),
      );
      expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
      expect(url.searchParams.has('X-Amz-Signature')).toBe(true);
    } finally {
      await app.close();
      process.env = original;
    }
  });
});
