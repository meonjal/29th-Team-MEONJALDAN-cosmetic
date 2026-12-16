import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import {
  ObjectStoragePort,
  StorageUnavailable,
} from '../src/storage/application';
import { MediaCleanup } from '../src/post-media/application/media-cleanup';
import { postgresEnv, testDatabase } from './test-database';

function sample(ext: string, seconds = 1) {
  // 64×48 단색 WebP. 로컬 FFmpeg 빌드에 WebP 인코더가 없어도 디코더를 검증한다.
  if (ext === 'webp')
    return Buffer.from(
      'UklGRkwAAABXRUJQVlA4IEAAAACQAwCdASpAADAAPm02mEkkIyKhIqgAgA2JZwB2AAAt4QkfWPDAAP75Hdv//kB//kB//kB//ID//iF3sYUAAAAA',
      'base64',
    );
  const dir = mkdtempSync(join(tmpdir(), 'post-media-test-')),
    file = join(dir, 'sample.' + ext);
  try {
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=blue:size=64x48:rate=5',
      '-threads',
      '1',
      ...(['mp4', 'mov'].includes(ext)
        ? ['-t', String(seconds), '-c:v', 'mpeg4']
        : ['-frames:v', '1']),
      file,
    ]);
    return readFileSync(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
describe('게시글 미디어 업로드', () => {
  const env = process.env,
    base = '/api/posts/media/',
    owner = randomUUID();
  let db: ReturnType<typeof testDatabase>,
    app: INestApplication,
    pg: StartedPostgreSqlContainer;
  let auth: Record<string, string>, other: Record<string, string>;
  const objects = new Map<string, { data: Buffer; mime: string }>();
  const bucket = createServer(async (req, res) => {
    const key = new URL(req.url ?? '', 'http://localhost').pathname.slice(
      '/test-media/'.length,
    );
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(key, {
        data: Buffer.concat(chunks),
        mime: req.headers['content-type'] ?? '',
      });
      res.end();
      return;
    }
    if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204).end();
      return;
    }
    const o = objects.get(key);
    if (!o) {
      res.writeHead(404).end();
      return;
    }
    res
      .writeHead(200, {
        'Content-Type': o.mime,
        'Content-Length': o.data.length,
      })
      .end(o.data);
  });
  const issue = (contentType: string, contentLength: number) =>
    request(app.getHttpServer())
      .post(base + 'upload-urls')
      .set(auth)
      .send({ contentType, contentLength });
  const done = (id: string, headers = auth) =>
    request(app.getHttpServer())
      .post(base + id + '/complete')
      .set(headers)
      .send({});
  const grant = async (mime: string, data: Buffer) => {
    const { body } = await issue(mime, data.length).expect(200);
    const url = new URL(body.data.uploadUrl);
    expect(url.hostname).toBe('127.0.0.1');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain(
      'content-length;content-type',
    );
    expect(
      (
        await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': mime },
          body: new Uint8Array(data),
        })
      ).ok,
    ).toBe(true);
    return body.data;
  };
  const row = async (id: string) =>
    (await db.query('select * from media_uploads where id=$1', [id]))[0];
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    await new Promise<void>((resolve) =>
      bucket.listen(0, '127.0.0.1', resolve),
    );
    const addr = bucket.address();
    if (!addr || typeof addr === 'string') throw Error();
    process.env = {
      ...env,
      ...postgresEnv(pg),
      STORAGE_PROVIDER: 's3',
      S3_BUCKET: 'test-media',
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: 'testing',
      AWS_SECRET_ACCESS_KEY: 'testing',
      AWS_ENDPOINT_URL_S3: 'http://127.0.0.1:' + addr.port,
    };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    const login = async (id: string) => {
      await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
      const { sessionId } = await app.get(SessionPort).issue(id);
      return {
        Cookie: 'cosmetic_session=' + sessionId,
        'X-CSRF-Protection': '1',
      };
    };
    auth = await login(owner);
    other = await login(randomUUID());
  }, 120000);
  afterAll(async () => {
    await app?.close();
    bucket.close();
    await pg?.stop();
    process.env = env;
  }, 30000);
  it('인증, CSRF, 형식, 크기, 소유권, 미업로드 파일을 검증한다', async () => {
    await request(app.getHttpServer())
      .post(base + 'upload-urls')
      .expect(401);
    await request(app.getHttpServer())
      .post(base + 'upload-urls')
      .set('Cookie', auth.Cookie)
      .expect(403);
    await issue('image/gif', 1).expect(400);
    await issue('video/mp4', 52428801).expect(400);
    await issue('image/png', 10485761).expect(400);
    const {
      body: { data },
    } = await issue('image/png', 100).expect(200);
    await done(data.uploadId, other).expect(404);
    await done(data.uploadId).expect(409);
    expect((await row(data.uploadId)).status).toBe('PENDING');
  });
  it.each([
    ['png', 'image/png'],
    ['jpg', 'image/jpeg'],
    ['webp', 'image/webp'],
    ['mp4', 'video/mp4'],
    ['mov', 'video/quicktime'],
  ])(
    '%s 업로드, 검증, 재시도와 원본 보호',
    async (ext, mime) => {
      const data = sample(ext, 10);
      const { uploadId, objectKey } = await grant(mime, data);
      const first = await done(uploadId).expect(200);
      const video = mime.startsWith('video/');
      expect(first.body.data).toMatchObject({
        uploadId,
        width: 64,
        height: 48,
        durationMs: video ? 10000 : null,
        fileSize: data.length,
        status: 'READY',
      });
      const saved = await row(uploadId);
      expect(saved.object_key).not.toBe(objectKey);
      if (video)
        expect(
          objects.get(saved.thumbnail_object_key)?.data.subarray(0, 2),
        ).toEqual(Buffer.from([255, 216]));
      objects.set(objectKey, { mime, data: Buffer.from('changed') });
      await done(uploadId).expect(200, first.body);
      expect(objects.get(saved.object_key)?.data).toEqual(data);
      await done(uploadId, other).expect(404);
    },
    30000,
  );
  it('파일 위장, 길이 초과 및 실제 용량 불일치를 차단한다', async () => {
    for (const [mime, data] of [
      ['image/jpeg', sample('png')],
      ['video/mp4', sample('mp4', 11)],
      ['image/png', Buffer.from('bad')],
    ] as const) {
      const info = await grant(mime, data);
      await done(info.uploadId).expect(400);
      expect((await row(info.uploadId)).status).toBe('FAILED');
    }
    const info = await grant('image/png', sample('png'));
    objects.set(info.objectKey, {
      mime: 'image/png',
      data: Buffer.from('bad'),
    });
    await done(info.uploadId).expect(400);
  }, 30000);
  it('저장소 장애 후 재시도하고 미완료 파일 삭제도 재시도한다', async () => {
    const info = await grant('image/png', sample('png'));
    const storage = app.get(ObjectStoragePort);
    const write = jest
      .spyOn(storage, 'writeObject')
      .mockRejectedValueOnce(new StorageUnavailable());
    await done(info.uploadId).expect(503);
    write.mockRestore();
    const pending = await row(info.uploadId);
    expect(pending.status).toBe('PENDING');
    expect(pending.staged_keys).toHaveLength(1);
    await done(info.uploadId).expect(200);
    const saved = await row(info.uploadId);
    expect(saved.staged_keys).toEqual(pending.staged_keys);
    await db.query(
      "update media_uploads set updated_at=now()-interval '1 day',expires_at=now()-interval '1 hour' where id=$1",
      [info.uploadId],
    );
    const deletion = jest
      .spyOn(storage, 'deleteObject')
      .mockRejectedValueOnce(new StorageUnavailable());
    await app.get(MediaCleanup).process();
    expect((await row(info.uploadId)).cleaned_at).toBeNull();
    deletion.mockRestore();
    // 만료 직전 시작한 PUT을 기다리는 2분 유예 이후의 정리 주기를 재현한다.
    await db.query(
      "update media_uploads set updated_at=now()-interval '3 minutes' where id=$1",
      [info.uploadId],
    );
    await app.get(MediaCleanup).process();
    expect((await row(info.uploadId)).cleaned_at).not.toBeNull();
    expect(objects.has(saved.object_key)).toBe(false);
  }, 30000);
  it('동시 완료는 하나의 결과를 보존하고 만료 정리는 연결된 파일을 유지한다', async () => {
    const info = await grant('image/png', sample('png'));
    const [a, b] = await Promise.all([
      done(info.uploadId).expect(200),
      done(info.uploadId).expect(200),
    ]);
    expect(a.body).toEqual(b.body);
    const saved = await row(info.uploadId);
    const used = await grant('video/mp4', sample('mp4'));
    await done(used.uploadId).expect(200);
    await db.query("update media_uploads set status='ATTACHED' where id=$1", [
      used.uploadId,
    ]);
    const attached = await row(used.uploadId);
    await db.query(
      "update media_uploads set updated_at=now()-interval '1 day',expires_at=now()-interval '1 hour' where id in ($1,$2)",
      [info.uploadId, used.uploadId],
    );
    await done(info.uploadId).expect(409);
    await app.get(MediaCleanup).process();
    expect((await row(info.uploadId)).status).toBe('EXPIRED');
    expect(objects.has(saved.object_key)).toBe(false);
    expect(objects.has(info.objectKey)).toBe(false);
    expect(objects.has(attached.object_key)).toBe(true);
    expect(objects.has(attached.thumbnail_object_key)).toBe(true);
    expect(objects.has(used.objectKey)).toBe(false);
  }, 30000);
});
