import { auditSql } from '../src/app/integrity';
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
import {
  BookmarkPostUseCase,
  CreatePostCommand,
  CreatePostUseCase,
  LikePostUseCase,
} from '../src/post/application';
import { CreatePostCommentUseCase } from '../src/post-comment/application';
import { IssueMedia, MediaUseCase } from '../src/post-media/application';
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
    owner = randomUUID(),
    reader = randomUUID();
  let db: ReturnType<typeof testDatabase>,
    app: INestApplication,
    pg: StartedPostgreSqlContainer;
  let topicIds: string[];
  let auth: Record<string, string>, other: Record<string, string>;
  const objects = new Map<string, { data: Buffer; mime: string }>();
  // 서명된 GET 만료 경계를 로컬 HTTP 저장소에서 재현한다.
  let readTime: number | undefined;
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
    if (req.method === 'GET' && readTime !== undefined) {
      const params = new URL(req.url ?? '', 'http://localhost').searchParams;
      const signed = params
        .get('X-Amz-Date')
        ?.replace(
          /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,
          '$1-$2-$3T$4:$5:$6Z',
        );
      if (
        !signed ||
        readTime >=
          Date.parse(signed) + Number(params.get('X-Amz-Expires')) * 1000
      ) {
        res.writeHead(403).end();
        return;
      }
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
    const choices = await request(app.getHttpServer())
      .get('/api/interests')
      .expect(200);
    topicIds = choices.body.data
      .slice(0, 2)
      .map((topic: { id: string }) => topic.id);
    const login = async (id: string) => {
      await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
      const { sessionId } = await app.get(SessionPort).issue(id);
      return {
        Cookie: 'cosmetic_session=' + sessionId,
        'X-CSRF-Protection': '1',
      };
    };
    auth = await login(owner);
    other = await login(reader);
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
    await request(app.getHttpServer())
      .post('/api/posts')
      .set(auth)
      .send({ mediaUploadIds: [used.uploadId], topicIds })
      .expect(201);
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
  it('세션 검증 이후 회원이 누락되면 모든 게시글 쓰기를 인증 오류로 거절한다', async () => {
    const userId = randomUUID();
    const postId = randomUUID();
    await db.query('INSERT INTO posts(id,user_id) VALUES ($1,$2)', [
      postId,
      owner,
    ]);
    const upload = new IssueMedia(userId, 'image/jpeg', 100);
    const unauthorized = { status: 401, detail: { code: 'USER_UNAUTHORIZED' } };
    await expect(app.get(MediaUseCase).issue(upload)).rejects.toMatchObject(
      unauthorized,
    );
    expect(await row(upload.upload.id)).toBeUndefined();
    await expect(
      app.get(CreatePostUseCase).create(
        new CreatePostCommand(userId, {
          mediaUploadIds: [upload.upload.id],
          topicIds,
        }),
      ),
    ).rejects.toMatchObject(unauthorized);
    await expect(
      app.get(LikePostUseCase).like({ postId, userId }),
    ).rejects.toMatchObject(unauthorized);
    await expect(
      app.get(BookmarkPostUseCase).bookmark({ postId, userId }),
    ).rejects.toMatchObject(unauthorized);
    await expect(
      app
        .get(CreatePostCommentUseCase)
        .create({ postId, userId, content: '댓글' }),
    ).rejects.toMatchObject(unauthorized);
  });
  it('여러 참조가 누락되면 미디어, 상품 옵션, 주제 순으로 오류를 반환한다', async () => {
    const missing = {
      topicIds: [randomUUID()],
      productTags: [{ productVariantId: randomUUID() }],
    };
    const absent = await publish([randomUUID()], missing).expect(404);
    expect(absent.body.error.code).toBe('POST_MEDIA_NOT_FOUND');
    const { uploadId: id } = await app
      .get(MediaUseCase)
      .issue(new IssueMedia(owner, 'image/jpeg', 100));
    await db.query(
      "UPDATE media_uploads SET status='READY', object_key=$2, width=1, height=1 WHERE id=$1",
      [id, 'post/' + id],
    );
    const invalid = await publish([id], missing).expect(404);
    expect(invalid.body.error.code).toBe('POST_PRODUCT_VARIANT_NOT_FOUND');
    expect((await row(id)).status).toBe('READY');
  });
  it('주제 없이 게시글을 발행할 수 없다', async () => {
    const id = await ready();
    await request(app.getHttpServer())
      .post('/api/posts')
      .set(auth)
      .send({ mediaUploadIds: [id] })
      .expect(400);
    expect((await row(id)).status).toBe('READY');
  });
  it('잘못된 주제를 거절한 뒤 같은 미디어와 등록된 주제로 재시도한다', async () => {
    const id = await ready();
    const topic = topicIds[0];
    for (const invalid of [[], ['립'], [topic, topic.toUpperCase()]])
      await publish([id], { topicIds: invalid }).expect(400);
    const unknown = await publish([id], {
      topicIds: [topic, randomUUID()],
      content: '없는 주제',
    }).expect(404);
    expect(unknown.body.error.code).toBe('POST_TOPIC_NOT_FOUND');
    expect(
      await db.query("SELECT id FROM posts WHERE content='없는 주제'"),
    ).toEqual([]);
    expect((await row(id)).status).toBe('READY');
    const { body } = await publish([id], { topicIds: [topic] }).expect(201);
    expect(
      await db.query('SELECT interest_id FROM post_topics WHERE post_id=$1', [
        body.data.id,
      ]),
    ).toEqual([{ interest_id: topic }]);
  });
  it('사진 5장을 동시에 검증하고 재시도 없이 모두 발행한다', async () => {
    const photo = sample('png');
    const uploads = await Promise.all(
      Array.from({ length: 5 }, () => grant('image/png', photo)),
    );
    const ids = uploads.map((file) => file.uploadId);
    const results = await Promise.all(ids.map((id) => done(id)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const { body } = await publish(ids).expect(201);
    const home = await request(app.getHttpServer())
      .get('/api/posts?limit=1')
      .set(auth)
      .expect(200);
    expect(home.body.data[0]).toMatchObject({
      id: body.data.id,
      mediaCount: 5,
      coverMedia: { mediaType: 'IMAGE' },
    });
    const saved = await db.query(
      'SELECT interest_id FROM post_topics WHERE post_id=$1',
      [body.data.id],
    );
    expect(saved.map((r) => r.interest_id).sort()).toEqual(
      [...topicIds].sort(),
    );
  }, 30000);
  const publish = (
    ids: string[],
    extra: Record<string, unknown> = {},
    headers = auth,
  ) =>
    request(app.getHttpServer())
      .post('/api/posts')
      .set(headers)
      .send({ mediaUploadIds: ids, topicIds, ...extra });
  const ready = async (video = false) => {
    const { uploadId } = await grant(
      video ? 'video/mp4' : 'image/png',
      sample(video ? 'mp4' : 'png'),
    );
    await done(uploadId).expect(200);
    return uploadId as string;
  };
  const tagAt = (mediaUploadId: string) => ({
    brandName: '직접',
    productName: '립',
    placement: { mediaUploadId, x: 0.000001, y: 0.999999 },
  });
  it('위치 입력 오류와 영상·다른 사진 참조를 거부하고 다시 작성한다', async () => {
    const image = await ready(),
      video = await ready(true);
    const tag = tagAt(image);
    for (const placement of [
      [],
      {},
      [tag.placement],
      { mediaUploadId: image, x: 0 },
      { ...tag.placement, x: '0' },
      { ...tag.placement, y: null },
      { ...tag.placement, y: 1.000001 },
      { ...tag.placement, x: -0.000001 },
      { ...tag.placement, x: 0.1234567 },
      tagAt(video).placement,
      tagAt(randomUUID()).placement,
    ]) {
      await publish([image, video], {
        productTags: [{ ...tag, placement }],
      }).expect(400);
    }
    await publish([image], { productTags: [tag] }, other).expect(404);
    await publish([image], {
      productTags: [tag, { ...tag, placement: null }],
    }).expect(400);
    expect((await row(image)).status).toBe('READY');
    const results = await Promise.all(
      [1, 2].map(() => publish([image, video], { productTags: [tag] })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const postId = results.find((r) => r.status === 201)?.body.data.id;
    const api = request(app.getHttpServer());
    const url = '/api/posts/' + postId;
    const {
      body: { data },
    } = await api.get(url).set(auth).expect(200);
    expect(data.productTags[0].placement).toEqual({
      postMediaId: data.media[0].id,
      x: 0.000001,
      y: 0.999999,
    });
    await expect(
      db.query('update post_product_tags set x=NULL where post_id=$1', [
        postId,
      ]),
    ).rejects.toMatchObject({ constraint: 'post_tags_placement_check' });
    const another = await publish([await ready()]).expect(201);
    for (const target of [
      data.media[1].id,
      randomUUID(),
      (await api.get('/api/posts/' + another.body.data.id).set(auth)).body.data
        .media[0].id,
    ]) {
      await db.query(
        'update post_product_tags set post_media_id=$1 where post_id=$2',
        [target, postId],
      );
      const broken = await db.query(auditSql);
      expect(broken).toContainEqual({
        rule: 'post_tag_placement',
        violations: 1,
      });
      const sign = jest.spyOn(app.get(ObjectStoragePort), 'presignGet');
      try {
        await api.get(url).set(auth).expect(404);
        expect(sign).not.toHaveBeenCalled();
      } finally {
        sign.mockRestore();
      }
    }
    await db.query(
      'update post_product_tags set post_media_id=$1 where post_id=$2',
      [data.media[0].id, postId],
    );
  }, 30000);
  it('상세 인증, 첨부 서명과 만료 후 재조회, 저장소 장애를 구분한다', async () => {
    const api = request(app.getHttpServer());
    const image = await ready();
    const post = await publish([image], {
      productTags: [{ ...tagAt(image), placement: null }],
    }).expect(201);
    const url = '/api/posts/' + post.body.data.id;
    await api.get('/api/posts/invalid').expect(401);
    await api
      .get(url)
      .set('Cookie', 'cosmetic_admin_session=' + randomUUID())
      .expect(401);
    await api.get('/api/posts/invalid').set(auth).expect(400);
    await api
      .get('/api/posts/' + randomUUID())
      .set(auth)
      .expect(404);
    await db.query(
      "update media_uploads set expires_at=now()-interval '1 day' where id=$1",
      [image],
    );
    const r = await api.get(url).set(auth).expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    const { data } = r.body;
    expect(data).toMatchObject({
      content: null,
      author: { id: owner, nickname: null, profileImageUrl: null },
      likeCount: 0,
      commentCount: 0,
      viewer: {
        isAuthor: true,
        isFollowingAuthor: false,
        hasLiked: false,
        hasBookmarked: false,
      },
    });
    expect(data.productTags[0].placement).toBeNull();
    expect(data.topics).toHaveLength(topicIds.length);
    expect(data).not.toHaveProperty('bookmarkCount');
    expect(Object.keys(data.media[0]).sort()).toEqual([
      'durationMs',
      'height',
      'id',
      'mediaType',
      'thumbnailUrl',
      'url',
      'width',
    ]);
    expect(new URL(data.media[0].url).searchParams.get('X-Amz-Expires')).toBe(
      '300',
    );
    const firstPage = async () =>
      (await api.get('/api/posts?limit=1').set(auth).expect(200)).body.data[0];
    const newest = await firstPage();
    expect(newest.id).toBe(data.id);
    expect(newest.coverMedia.id).toBe(data.media[0].id);
    const address = newest.coverMedia.url;
    const stamp = new URL(address).searchParams.get('X-Amz-Date') as string;
    const start = Date.UTC(
      +stamp.slice(0, 4),
      +stamp.slice(4, 6) - 1,
      +stamp.slice(6, 8),
      +stamp.slice(9, 11),
      +stamp.slice(11, 13),
      +stamp.slice(13, 15),
    );
    try {
      readTime = start + 299999;
      expect((await fetch(address)).status).toBe(200);
      readTime = start + 300000;
      expect((await fetch(address)).status).toBe(403);
      // 다음 초에 재발급한 주소는 기존 주소의 만료 시각에도 유효하다.
      await new Promise((resolve) => setTimeout(resolve, 1050));
      const freshCover = (await firstPage()).coverMedia;
      expect((await fetch(freshCover.url)).status).toBe(200);
      const refreshed = await api.get(url).set(auth).expect(200);
      expect((await fetch(refreshed.body.data.media[0].url)).status).toBe(200);
    } finally {
      readTime = undefined;
    }
    const storage = app.get(ObjectStoragePort);
    const sign = jest
      .spyOn(storage, 'presignGet')
      .mockRejectedValueOnce(new StorageUnavailable());
    try {
      await api.get(url).set(other).expect(503);
    } finally {
      sign.mockRestore();
    }
    await api.get(url).set(other).expect(200);
  }, 30000);
  it('대표 사진 변경과 조회가 겹쳐도 작성자 정보가 섞이지 않고 첨부 소유권 위반을 차단한다', async () => {
    const api = request(app.getHttpServer());
    const image = await ready();
    const result = await publish([image]).expect(201);
    const url = '/api/posts/' + result.body.data.id;
    const get = () => api.get(url).set(other);
    const key = 'users/' + owner + '/profile/' + randomUUID() + '.png';
    const nick = '소유자';
    const unread = async () =>
      (
        await api
          .get('/api/users/me/notifications/unread-count')
          .set(other)
          .expect(200)
      ).body;
    const initial = await unread();
    try {
      const [reads] = await Promise.all([
        Promise.all(Array.from({ length: 8 }, () => get().expect(200))),
        db.query(
          'UPDATE users SET nickname=$1,profile_image_object_keys=ARRAY[$2::text] WHERE id=$3',
          [nick, key, owner],
        ),
      ]);
      for (const r of [...reads, await get().expect(200)]) {
        const { author } = r.body.data;
        expect(author.id).toBe(owner);
        if (author.nickname === null) expect(author.profileImageUrl).toBeNull();
        else {
          expect(author.nickname).toBe(nick);
          expect(new URL(author.profileImageUrl).pathname).toContain(key);
        }
      }
      expect((await get()).body.data.author.nickname).toBe(nick);
      expect(await unread()).toEqual(initial);
    } finally {
      await db.query(
        "UPDATE users SET nickname=null,profile_image_object_keys='{}' WHERE id=$1",
        [owner],
      );
    }
    const original = (
      await db.query('select object_key from media_uploads where id=$1', [
        image,
      ])
    )[0].object_key;
    const sign = jest.spyOn(app.get(ObjectStoragePort), 'presignGet');
    try {
      await db.query('UPDATE media_uploads SET object_key=$1 WHERE id=$2', [
        original.replace(owner, reader),
        image,
      ]);
      await get().expect(404);
      await db.query(
        "UPDATE media_uploads SET object_key=$1,status='READY' WHERE id=$2",
        [original, image],
      );
      await get().expect(404);
      expect(sign).not.toHaveBeenCalled();
    } finally {
      sign.mockRestore();
      await db.query(
        "UPDATE media_uploads SET object_key=$1,status='ATTACHED' WHERE id=$2",
        [original, image],
      );
    }
  }, 30000);
  it('반응 등록·취소와 상세 조회가 겹쳐도 한 시점의 집계와 조회자 상태를 보인다', async () => {
    const api = request(app.getHttpServer());
    const post = await publish([await ready()]).expect(201);
    const url = '/api/posts/' + post.body.data.id;
    const follow = '/api/users/' + owner + '/follow';
    const detail = () => api.get(url).set(other).expect(200);
    for (const method of ['put', 'delete'] as const) {
      const reads = await Promise.all([
        Promise.all(Array.from({ length: 6 }, detail)),
        ...[url + '/like', url + '/bookmark', follow].map((path) =>
          api[method](path).set(other).expect(204),
        ),
        api
          .post(url + '/comments')
          .set(other)
          .send({ content: '반응' })
          .expect(201),
      ] as const);
      for (const {
        body: { data },
      } of reads[0])
        expect(data.likeCount).toBe(Number(data.viewer.hasLiked));
      const on = method === 'put';
      expect((await detail()).body.data).toMatchObject({
        likeCount: Number(on),
        commentCount: on ? 1 : 2,
        viewer: {
          isAuthor: false,
          hasLiked: on,
          hasBookmarked: on,
          isFollowingAuthor: on,
        },
      });
      expect((await api.get(url).set(auth)).body.data.viewer).toEqual({
        isAuthor: true,
        hasLiked: false,
        hasBookmarked: false,
        isFollowingAuthor: false,
      });
    }
  }, 30000);
  it('영상 2개를 거절한 뒤 같은 영상과 사진 4장, 본문 500자로 다시 발행할 수 있다', async () => {
    const first = await ready(true);
    const second = await ready(true);
    const rejected = await publish([first, second]).expect(400);
    expect(rejected.body.error.code).toBe('POST_INVALID_MEDIA_COUNT');
    expect((await row(first)).status).toBe('READY');
    expect((await row(second)).status).toBe('READY');

    const ids = [
      first,
      await ready(),
      await ready(),
      await ready(),
      await ready(),
    ];
    const tooMany = await publish([...ids, randomUUID()]).expect(400);
    expect(tooMany.body.error.code).toBe('POST_INVALID_MEDIA_COUNT');
    const tags = Array.from({ length: 20 }, (_, i) => ({
      ...tagAt(ids[1]),
      productName: '립' + i,
    }));
    const { body } = await publish(ids, {
      content: '😀'.repeat(500),
      productTags: tags,
    }).expect(201);
    const api = request(app.getHttpServer());
    const path = '/api/posts/' + body.data.id;
    for (const headers of [auth, other])
      await api
        .put(path + '/like')
        .set(headers)
        .expect(204);
    for (let i = 0; i < 3; i++)
      await api
        .post(path + '/comments')
        .set(auth)
        .send({ content: '댓글' })
        .expect(201);
    const detail = (await api.get(path).set(auth).expect(200)).body.data;
    expect(detail).toMatchObject({
      content: '😀'.repeat(500),
      likeCount: 2,
      commentCount: 3,
    });
    expect(detail.media).toHaveLength(5);
    expect(detail.productTags).toHaveLength(20);
    const postId = body.data.id;
    await expect(
      db.query('UPDATE posts SET content=$1 WHERE id=$2', [
        '가'.repeat(501),
        postId,
      ]),
    ).rejects.toMatchObject({ constraint: 'posts_content_check' });
    await expect(
      db.query(
        'UPDATE post_media SET sort_order=5 WHERE post_id=$1 AND sort_order=4',
        [postId],
      ),
    ).rejects.toMatchObject({ constraint: 'post_media_order_check' });
  }, 30000);
  it('실제 발행 시 전체·새 글 수신 설정을 모두 켠 기존 팔로워에게만 알린다', async () => {
    const api = request(app.getHttpServer());
    const url = '/api/users/' + owner + '/follow';
    const before = await publish([await ready()]).expect(201);
    await db.query('INSERT INTO notification_settings(user_id) VALUES ($1)', [
      reader,
    ]);
    await api.put(url).set(other).expect(204);
    const recipients = async (postId: string) =>
      db.query(
        "SELECT recipient_user_id FROM in_app_notifications WHERE type='FOLLOWED_USER_POST_PUBLISHED' AND post_id=$1",
        [postId],
      );
    expect(await recipients(before.body.data.id)).toEqual([]);
    const first = await publish([await ready()]).expect(201);
    expect(await recipients(first.body.data.id)).toEqual([
      { recipient_user_id: reader },
    ]);
    await api
      .patch('/api/users/me/notification-settings')
      .set(other)
      .send({ version: 1, followedUserPostEnabled: false })
      .expect(200);
    const muted = await publish([await ready()]).expect(201);
    expect(await recipients(muted.body.data.id)).toEqual([]);
    await api.delete(url).set(other).expect(204);
    expect(await recipients(first.body.data.id)).toEqual([
      { recipient_user_id: reader },
    ]);
  }, 30000);
  it('사진 게시글에 독자와 작성자가 텍스트 댓글을 남긴다', async () => {
    const post = await publish([await ready()], {
      content: '오늘의 메이크업',
    }).expect(201);
    const postId = post.body.data.id;
    const url = '/api/posts/' + postId + '/comments';
    for (const [headers, userId, content] of [
      [other, reader, '발색이 예뻐요 😊\n색상이 궁금해요!'],
      [auth, owner, '저는  2호를 사용했어요.'],
    ] as const) {
      const {
        body: { data },
      } = await request(app.getHttpServer())
        .post(url)
        .set(headers)
        .send({ content: '  ' + content + '  ' })
        .expect(201);
      const rows = await db.query(
        'SELECT user_id, content, created_at FROM post_comments WHERE id=$1 AND post_id=$2',
        [data.id, postId],
      );
      expect(rows).toEqual([
        { user_id: userId, content, created_at: new Date(data.createdAt) },
      ]);
    }
  }, 30000);
  it('사진 게시글을 작성한 뒤 독자가 좋아요를 재시도하고 작성자도 등록한다', async () => {
    const post = await publish([await ready()], {
      content: '발색 후기',
    }).expect(201);
    const postId = post.body.data.id;
    const url = '/api/posts/' + postId + '/like';
    const likes = () =>
      db.query(
        'SELECT user_id, created_at::text FROM post_likes WHERE post_id=$1',
        [postId],
      );
    const api = request(app.getHttpServer());
    await api.put(url).set(other).expect(204, '');
    const first = await likes();
    expect(first).toEqual([
      { user_id: reader, created_at: expect.any(String) },
    ]);
    await api.put(url).set(other).expect(204, '');
    expect(await likes()).toEqual(first);
    await api.put(url).set(auth).expect(204, '');
    expect((await likes()).map((row) => row.user_id).sort()).toEqual(
      [owner, reader].sort(),
    );
  }, 30000);
  it('사진 게시글에서 독자가 좋아요와 북마크를 각각 취소하고 다시 등록해도 다른 기록은 유지된다', async () => {
    const post = await publish([await ready()], {
      content: '발색 후기',
    }).expect(201);
    const id = post.body.data.id;
    const url = '/api/posts/' + id;
    const api = request(app.getHttpServer());
    const bookmarks = () =>
      db.query(
        'SELECT user_id, created_at::text FROM post_bookmarks WHERE post_id=$1',
        [id],
      );
    const likes = () =>
      db.query('SELECT user_id FROM post_likes WHERE post_id=$1', [id]);

    await api
      .put(url + '/like')
      .set(other)
      .expect(204);
    expect(await bookmarks()).toEqual([]);
    await api
      .put(url + '/bookmark')
      .set(other)
      .expect(204, '');
    const first = await bookmarks();
    expect(first).toEqual([
      { user_id: reader, created_at: expect.any(String) },
    ]);
    await api
      .put(url + '/bookmark')
      .set(other)
      .expect(204, '');
    expect(await bookmarks()).toEqual(first);

    await api
      .put(url + '/bookmark')
      .set(auth)
      .expect(204);
    expect(await likes()).toEqual([{ user_id: reader }]);
    await api
      .put(url + '/like')
      .set(auth)
      .expect(204);
    for (const rows of [await bookmarks(), await likes()]) {
      expect(rows.map((row) => row.user_id).sort()).toEqual(
        [owner, reader].sort(),
      );
    }

    const writerBookmark = (await bookmarks()).filter(
      (row) => row.user_id === owner,
    );
    await api
      .delete(url + '/bookmark')
      .set(other)
      .expect(204, '');
    expect(await bookmarks()).toEqual(writerBookmark);
    expect((await likes()).map((row) => row.user_id).sort()).toEqual(
      [owner, reader].sort(),
    );
    await api
      .put(url + '/bookmark')
      .set(other)
      .expect(204);
    const restored = await bookmarks();
    expect(restored).toHaveLength(2);
    expect(restored).toEqual(expect.arrayContaining(writerBookmark));
    const savedAgain = restored.find((row) => row.user_id === reader);
    expect(savedAgain?.created_at).toEqual(expect.any(String));
    expect(savedAgain?.created_at).not.toBe(first[0].created_at);

    await api
      .delete(url + '/like')
      .set(other)
      .expect(204, '');
    expect(await likes()).toEqual([{ user_id: owner }]);
    expect(await bookmarks()).toEqual(expect.arrayContaining(restored));
    await api
      .put(url + '/like')
      .set(other)
      .expect(204);
    expect((await likes()).map((row) => row.user_id).sort()).toEqual(
      [owner, reader].sort(),
    );
    expect(await bookmarks()).toHaveLength(2);
  }, 30000);
  it('혼합 미디어와 상품 태그를 입력 순서대로 저장하고 마스터 변경 후에도 스냅샷을 유지한다', async () => {
    const brand = randomUUID(),
      product = randomUUID(),
      basic = randomUUID();
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    await db.query('insert into brands(id,name,sort_order) values ($1,$2,0)', [
      brand,
      '시연',
    ]);
    await db.query(
      'insert into products(id,brand_id,category_id,name) select $1,$2,id,$3 from product_categories c where c.is_active and not exists(select from product_categories k where k.parent_id=c.id) limit 1',
      [product, brand, '틴트'],
    );
    await db.query(
      'insert into products(id,brand_id,category_id,name) select $1,$2,id,$3 from product_categories c where c.is_active and not exists(select from product_categories k where k.parent_id=c.id) limit 1',
      [basic, brand, '토너'],
    );
    await db.query(
      "insert into product_variants(id,product_id,name,is_default,sort_order) values ($1,$4,'로즈',false,0),($2,$4,'코랄',false,1),($3,$5,'기본',true,0)",
      [a, b, c, product, basic],
    );
    const ids = [await ready(true), await ready()];
    const tags = [
      { productVariantId: b, placement: { mediaUploadId: ids[1], x: 0, y: 1 } },
      { brandName: ' 직접 ', productName: ' 크림 ' },
      { productVariantId: c },
      { productVariantId: a },
      { brandName: '직접', productName: '세럼', variantName: ' 50ml ' },
    ];
    const {
      body: { data },
    } = await publish(ids, { content: ' 본문 ', productTags: tags }).expect(
      201,
    );
    expect(data.createdAt).toBeTruthy();
    expect(
      await db.query('select user_id,content from posts where id=$1', [
        data.id,
      ]),
    ).toEqual([{ user_id: owner, content: '본문' }]);
    expect(
      await db.query(
        'select media_upload_id,status from post_media join media_uploads on media_upload_id=media_uploads.id where post_id=$1 order by sort_order',
        [data.id],
      ),
    ).toEqual(
      ids.map((media_upload_id) => ({ media_upload_id, status: 'ATTACHED' })),
    );
    await db.query("update products set name='변경' where id=$1", [product]);
    expect(
      await db.query(
        'select product_variant_id,brand_name,product_name,variant_name from post_product_tags where post_id=$1 order by sort_order',
        [data.id],
      ),
    ).toEqual(
      [
        [b, '시연', '틴트', '코랄'],
        [null, '직접', '크림', null],
        [c, '시연', '토너', null],
        [a, '시연', '틴트', '로즈'],
        [null, '직접', '세럼', '50ml'],
      ].map(([product_variant_id, brand_name, product_name, variant_name]) => ({
        product_variant_id,
        brand_name,
        product_name,
        variant_name,
      })),
    );
    expect(
      await db.query(
        "select id from brands where name='직접' union all select id from products where name in ('크림','세럼')",
      ),
    ).toEqual([]);
    const api = request(app.getHttpServer());
    const detail = await api
      .get('/api/posts/' + data.id)
      .set(other)
      .expect(200);
    const { media, productTags } = detail.body.data;
    const list = (
      await api
        .get('/api/brands/' + brand + '/posts')
        .set(other)
        .expect(200)
    ).body;
    expect(list.data).toHaveLength(1);
    expect(list.data[0]).toMatchObject({
      id: data.id,
      mediaCount: 2,
      coverMedia: {
        id: media[0].id,
        mediaType: 'VIDEO',
        thumbnailUrl: expect.any(String),
      },
    });
    expect((await fetch(list.data[0].coverMedia.thumbnailUrl)).status).toBe(
      200,
    );
    expect(
      (
        await api
          .get('/api/posts?topicId=' + topicIds[0] + '&limit=1')
          .set(other)
          .expect(200)
      ).body.data[0].id,
    ).toBe(data.id);

    expect(media[0]).toMatchObject({
      mediaType: 'VIDEO',
      durationMs: expect.any(Number),
      thumbnailUrl: expect.any(String),
    });
    expect((await fetch(media[0].thumbnailUrl)).status).toBe(200);
    expect(productTags[0]).toMatchObject({
      brandId: brand,
      productName: '틴트',
      variantName: '코랄',
      placement: { postMediaId: media[1].id, x: 0, y: 1 },
    });
    expect(productTags[1]).toMatchObject({ brandId: null, placement: null });
    expect(productTags[2].variantName).toBeNull();
    await publish(ids).expect(409);
  }, 30000);
  it('인증과 소유권, 요청 형식, 상태와 만료 시각을 검증한다', async () => {
    const id = await ready(),
      tag = { productVariantId: randomUUID() };
    await request(app.getHttpServer()).post('/api/posts').expect(401);
    await publish([id], {}, { Cookie: auth.Cookie }).expect(403);
    await publish([id], {}, other).expect(404);
    await publish([randomUUID()]).expect(404);
    await publish([]).expect(400);
    await publish([id, id]).expect(400);
    for (const extra of [
      { content: 'a'.repeat(501) },
      { userId: owner },
      { hashtags: ['a'] },
      { productTags: [tag, tag] },
      { productTags: [{ ...tag, productName: '위조' }] },
      { productTags: [{ brandName: '누락' }] },
      { productTags: [{ productName: '누락' }] },
      { productTags: [{}] },
      { productTags: Array(21).fill(tag) },
      {
        productTags: [
          { brandName: 'a', productName: 'b' },
          { brandName: ' a ', productName: 'b' },
        ],
      },
    ])
      await publish([id], extra).expect(400);
    await publish([id], { productTags: [tag] }).expect(404);
    expect((await row(id)).status).toBe('READY');
    const pending = (await issue('image/png', 10)).body.data.uploadId;
    await publish([pending]).expect(409);
    await db.query("update media_uploads set status='FAILED' where id=$1", [
      pending,
    ]);
    await publish([pending]).expect(409);
    await db.query(
      "update media_uploads set expires_at=now()-interval '1 hour' where id=$1",
      [id],
    );
    const [response] = await Promise.all([
      publish([id]),
      app.get(MediaCleanup).process(),
    ]);
    expect(response.status).toBe(409);
    expect((await row(id)).status).toBe('EXPIRED');
  }, 30000);
  it('첨부 갱신 실패 시 모든 쓰기를 롤백하고 같은 사진으로 재시도한다', async () => {
    const id = await ready();
    const extra = {
      content: '롤백 확인',
      productTags: [{ brandName: '브랜드', productName: '테스트' }],
    };
    await db.query(
      'create function skip_attach() returns trigger language plpgsql as $$ begin return null; end $$',
    );
    await db.query(
      "create trigger skip_attach before update on media_uploads for each row when (new.status='ATTACHED') execute function skip_attach()",
    );
    try {
      await publish([id], extra).expect(409);
    } finally {
      await db.query('drop trigger skip_attach on media_uploads');
      await db.query('drop function skip_attach()');
    }
    expect((await row(id)).status).toBe('READY');
    expect(
      await db.query(
        "select id from posts where content='롤백 확인' union all select id from post_product_tags where product_name='테스트' union all select id from post_media where media_upload_id=$1",
        [id],
      ),
    ).toEqual([]);
    await publish([id], extra).expect(201);
  }, 30000);
  it('두 사진을 반대 순서로 동시에 첨부하면 한 게시글만 생성된다', async () => {
    const a = await ready(),
      b = await ready();
    const responses = await Promise.all([publish([a, b]), publish([b, a])]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await db.query(
        'select distinct post_id from post_media where media_upload_id in ($1,$2)',
        [a, b],
      ),
    ).toHaveLength(1);
  }, 30000);

  const api = () => request(app.getHttpServer());
  const remove = (url: string) => api().delete(url).set(auth);
  it('작성자 삭제, 재시도, 권한과 삭제된 북마크·댓글·반응의 수명', async () => {
    const image = await ready();
    const post = await publish([image], {
      content: '비공개 처리할 본문',
      productTags: [tagAt(image)],
    }).expect(201);
    const id = post.body.data.id,
      url = '/api/posts/' + id;
    await api().delete(url).set('X-CSRF-Protection', '1').expect(401);
    await api().delete(url).set('Cookie', auth.Cookie).expect(403);
    await remove('/api/posts/invalid').expect(400);
    await remove('/api/posts/' + randomUUID()).expect(404);
    await api().delete(url).set(other).expect(403);
    const comment = await api()
      .post(url + '/comments')
      .set(other)
      .send({ content: '질문' })
      .expect(201);
    for (const path of ['/like', '/bookmark'])
      await api()
        .put(url + path)
        .set(other)
        .expect(204);
    const state = async () =>
      (
        await db.query(
          'SELECT content,deleted_at::text FROM posts WHERE id=$1',
          [id],
        )
      )[0];
    await Promise.all([remove(url).expect(204), remove(url).expect(204)]);
    const first = await state();
    expect(first).toEqual({ content: null, deleted_at: expect.any(String) });
    await remove(url).expect(204);
    expect(await state()).toEqual(first);
    await api().delete(url).set(other).expect(404);
    for (const headers of [auth, other])
      await api().get(url).set(headers).expect(404);
    const saved = async () =>
      (
        await api().get('/api/users/me/bookmarks').set(other).expect(200)
      ).body.data.find((item: { postId: string }) => item.postId === id);
    expect(await saved()).toEqual({
      postId: id,
      bookmarkedAt: expect.any(String),
      status: 'DELETED',
      post: null,
    });
    await api()
      .get(url + '/comments')
      .set(other)
      .expect(404);
    await api()
      .post(url + '/comments')
      .set(other)
      .send({ content: '새 댓글' })
      .expect(404);
    const child = url + '/comments/' + comment.body.data.id;
    await api()
      .patch(child)
      .set(other)
      .send({ content: '수정', expectedVersion: 1 })
      .expect(404);
    await api().delete(child).set(other).expect(404);
    for (const path of ['/like', '/bookmark']) {
      await api()
        .put(url + path)
        .set(other)
        .expect(404);
      await api()
        .delete(url + path)
        .set(other)
        .expect(204);
    }
    expect(await saved()).toBeUndefined();
    await publish([image]).expect(409);
  }, 30000);

  it('파일 예약 실패는 롤백하고 소유자가 다른 첨부는 삭제하지 않는다', async () => {
    const image = await ready(),
      key = (await row(image)).object_key;
    const id = (await publish([image], { content: '남겨둘 글' }).expect(201))
      .body.data.id;
    const url = '/api/posts/' + id;
    await db.query('UPDATE media_uploads SET user_id=$1 WHERE id=$2', [
      reader,
      image,
    ]);
    await remove(url).expect(500);
    await db.query('UPDATE media_uploads SET user_id=$1 WHERE id=$2', [
      owner,
      image,
    ]);
    await db.query(
      "CREATE FUNCTION fail_retire() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'rollback'; END $$; CREATE TRIGGER fail_retire BEFORE INSERT ON storage_object_deletions FOR EACH ROW EXECUTE FUNCTION fail_retire()",
    );
    try {
      await remove(url).expect(500);
    } finally {
      await db.query(
        'DROP TRIGGER fail_retire ON storage_object_deletions; DROP FUNCTION fail_retire()',
      );
    }
    expect(
      await db.query('SELECT deleted_at,content FROM posts WHERE id=$1', [id]),
    ).toEqual([{ deleted_at: null, content: '남겨둘 글' }]);
    expect(
      await db.query(
        'SELECT 1 FROM storage_object_deletions WHERE object_key=$1',
        [key],
      ),
    ).toHaveLength(0);
    expect(objects.has(key)).toBe(true);
    await remove(url).expect(204);
  }, 30000);

  it('사진 4개와 영상의 원본·썸네일 중 실패한 키만 다시 정리한다', async () => {
    await app.get(MediaCleanup).process();
    const uploads = [
      await ready(true),
      await ready(),
      await ready(),
      await ready(),
      await ready(),
    ];
    const keys = (await Promise.all(uploads.map(row))).flatMap((r) =>
      [r.object_key, r.thumbnail_object_key].filter(Boolean),
    );
    expect(keys).toHaveLength(6);
    const id = (await publish(uploads).expect(201)).body.data.id;
    await remove('/api/posts/' + id).expect(204);
    expect(keys.every((key) => objects.has(key))).toBe(true);
    const storage = app.get(ObjectStoragePort);
    const fail = jest
      .spyOn(storage, 'deleteObject')
      .mockRejectedValueOnce(new StorageUnavailable());
    try {
      await Promise.all([
        app.get(MediaCleanup).process(),
        app.get(MediaCleanup).process(),
      ]);
    } finally {
      fail.mockRestore();
    }
    const remaining = keys.filter((key) => objects.has(key));
    expect(remaining).toHaveLength(1);
    const pending = await db.query(
      'UPDATE storage_object_deletions SET next_attempt_at=now() WHERE object_key=ANY($1) AND next_attempt_at IS NOT NULL RETURNING object_key',
      [keys],
    );
    expect(pending).toEqual([{ object_key: remaining[0] }]);
    await app.get(MediaCleanup).process();
    expect(keys.some((key) => objects.has(key))).toBe(false);
  }, 30000);

  it.each(['like', 'bookmark', 'comments', 'edit'])(
    '삭제와 %s 경합은 먼저 잠금을 요청한 순서로 처리한다',
    async (kind) => {
      for (const deleteFirst of [false, true]) {
        const id = (await publish([await ready()]).expect(201)).body.data.id;
        const url = '/api/posts/' + id;
        const comment =
          kind === 'edit'
            ? (
                await api()
                  .post(url + '/comments')
                  .set(other)
                  .send({ content: '원문' })
                  .expect(201)
              ).body.data.id
            : null;
        const react = () =>
          kind === 'edit'
            ? api()
                .patch(url + '/comments/' + comment)
                .set(other)
                .send({ content: '수정', expectedVersion: 1 })
            : kind === 'comments'
              ? api()
                  .post(url + '/comments')
                  .set(other)
                  .send({ content: '질문' })
              : api()
                  .put(url + '/' + kind)
                  .set(other);
        const lock = await app.get(Database).client.$client.connect();
        const pending: Promise<number>[] = [];
        try {
          await lock.query('BEGIN');
          await lock.query('SELECT 1 FROM posts WHERE id=$1 FOR UPDATE', [id]);
          for (const op of deleteFirst
            ? [() => remove(url), react]
            : [react, () => remove(url)]) {
            pending.push(op().then((r) => r.status));
            const deadline = Date.now() + 4000;
            while (true) {
              const result = await lock.query(
                'SELECT count(*)::int n FROM pg_locks WHERE NOT granted AND cardinality(pg_blocking_pids(pid))>0',
              );
              if (result.rows[0].n >= pending.length) break;
              if (Date.now() > deadline) throw Error('게시글 잠금 대기 실패');
              await new Promise((resolve) => setTimeout(resolve, 10));
            }
          }
        } finally {
          await lock.query('ROLLBACK');
          lock.release();
        }
        const ok = kind === 'comments' ? 201 : kind === 'edit' ? 200 : 204;
        expect(await Promise.all(pending)).toEqual(
          deleteFirst ? [204, 404] : [ok, 204],
        );
        await api().get(url).set(other).expect(404);
      }
    },
    30000,
  );
});
