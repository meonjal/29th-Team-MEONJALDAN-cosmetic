import { runPostListLoad } from './post-list-load';
import { randomUUID } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { Database } from '../src/app/persistence.module';
import { UserApiModule } from '../src/app/user-api.module';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import {
  ObjectStoragePort,
  StorageUnavailable,
} from '../src/storage/application';
import { testDatabase, postgresEnv } from './test-database';

describe('게시글 목록', () => {
  const env = process.env;
  let pg: StartedPostgreSqlContainer,
    app: INestApplication,
    db: ReturnType<typeof testDatabase>;
  const author = randomUUID(),
    reader = randomUUID(),
    empty = randomUUID(),
    brand = randomUUID(),
    second = randomUUID(),
    other = randomUUID();
  let topic: string, alt: string, owner: string, guest: string;
  let sign: jest.SpyInstance;
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(pg) };
    app = await createModuleApp(UserApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    sign = jest
      .spyOn(app.get(ObjectStoragePort), 'presignGet')
      .mockResolvedValue('https://example.org/signed');
    for (const id of [author, reader, empty]) {
      await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
      await db.query('INSERT INTO notification_settings(user_id) VALUES ($1)', [
        id,
      ]);
    }
    for (const id of [brand, second, other])
      await db.query(
        'INSERT INTO brands(id,name,sort_order) VALUES ($1,$2,0)',
        [id, id],
      );
    const topics = await db.query(
      'SELECT id FROM interests ORDER BY sort_order LIMIT 2',
    );
    topic = topics[0].id;
    alt = topics[1].id;
    const cookie = async (id: string) =>
      'cosmetic_session=' + (await app.get(SessionPort).issue(id)).sessionId;
    owner = await cookie(author);
    guest = await cookie(reader);
  }, 120000);
  afterAll(async () => {
    sign?.mockRestore();
    process.env = env;
    await app?.close();
    await pg?.stop();
  }, 30000);
  beforeEach(async () => {
    await db.query(
      'TRUNCATE posts,post_media,media_uploads,post_topics,post_product_tags,post_bookmarks,post_comments,post_likes,in_app_notifications,user_follows',
    );
    sign.mockClear();
  });
  const idPath = (id: string) => 'users/' + id + '/posts';
  const brandPath = (id: string) => 'brands/' + id + '/posts';
  const byTopic = (id: string) => 'posts?topicId=' + id;
  const following = 'users/me/following-posts';
  const follow = (
    id: string,
    method: 'put' | 'delete' = 'put',
    cookie = guest,
  ) =>
    request(app.getHttpServer())
      [method]('/api/users/' + id + '/follow')
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .expect(204);
  const saved = 'users/me/bookmarks';
  const get = (path: string, cookie = guest) =>
    request(app.getHttpServer())
      .get('/api/' + path)
      .set('Cookie', cookie);
  const change = (
    post: string,
    kind = 'bookmark',
    method: 'put' | 'delete' = 'put',
    cookie = guest,
  ) =>
    request(app.getHttpServer())
      [method]('/api/posts/' + post + '/' + kind)
      .set('Cookie', cookie)
      .set('X-CSRF-Protection', '1')
      .expect(204);
  const list = async (path: string, cookie = guest) =>
    (
      await get(path, cookie)
        .expect('Cache-Control', 'private, no-store')
        .expect(200)
    ).body;
  const ids = (page: { data: { id?: string; postId?: string }[] }) =>
    page.data.map((item) => item.postId ?? item.id);
  async function seed(n: number, uid = author, subject = topic) {
    const posts = Array.from({ length: n }, () => randomUUID())
      .sort()
      .reverse();
    await db.query(
      `WITH input AS (SELECT id,gen_random_uuid() file FROM unnest($1::uuid[]) id),
 p AS (INSERT INTO posts(id,user_id,content,created_at) SELECT id,$2,repeat('가',500),'2026-01-01T00:00:00.000001Z' FROM input),
 t AS (INSERT INTO post_topics SELECT id,$3 FROM input),
 u AS (INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at)
 SELECT file,$2,'IMAGE','image/png',100,'temp/'||file,'post/'||$2::uuid||'/images/'||file||'.png',800,600,'ATTACHED',now()+interval '1 day' FROM input)
 INSERT INTO post_media(id,post_id,media_upload_id,sort_order) SELECT gen_random_uuid(),id,file,0 FROM input`,
      [posts, uid, subject],
    );
    return posts;
  }
  it('미인증, 없는 조건, 빈 목록, 잘못된 페이지 입력을 구분한다', async () => {
    for (const path of [
      'posts',
      idPath(empty),
      byTopic(topic),
      brandPath(other),
      saved,
      following,
    ]) {
      await request(app.getHttpServer())
        .get('/api/' + path)
        .expect(401);
      expect(await list(path)).toEqual({
        data: [],
        pagination: { nextCursor: null },
      });
    }
    for (const path of [
      byTopic(randomUUID()),
      idPath(randomUUID()),
      brandPath(randomUUID()),
    ])
      await get(path).expect(404);
    for (const path of [
      byTopic(''),
      byTopic('invalid'),
      byTopic(topic) + '&topicId=' + alt,
      idPath('bad'),
      brandPath('bad'),
      saved + '?userId=' + author,
      saved + '?topicId=' + topic,
      following + '?userId=' + author,
      following + '?topicId=' + topic,
      following + '?limit=0',
      following + '?limit=51',
      following + '?limit=1.5',
      following + '?cursor=',
      following + '?cursor=' + 'a'.repeat(2049),
      'posts?limit=0',
      'posts?limit=51',
      'posts?limit=1.5',
      'posts?limit=-2',
      'posts?cursor=',
      'posts?cursor=invalid',
    ])
      await get(path).expect(400);
    await get('users/' + reader + '/following-posts').expect(404);
    await get('users/' + reader + '/bookmarks').expect(404);
    await get('posts', 'cosmetic_session=' + randomUUID()).expect(401);
  });
  describe.each(['posts', following])('%s 페이지 경계', (path) => {
    it.each([1, 19, 20, 21, 49, 50, 51])(
      '글 %i건의 동일 시각 경계에서 누락과 중복이 없고 추가 행은 서명하지 않는다',
      async (n) => {
        const posts = await seed(n);
        if (path === following) await follow(author);
        const page = await list(path);
        expect(sign).toHaveBeenCalledTimes(Math.min(n, 20));
        expect(ids(page)).toEqual(posts.slice(0, 20));
        expect(Boolean(page.pagination.nextCursor)).toBe(n > 20);
        const large = await list(path + '?limit=50');
        expect(ids(large)).toEqual(posts.slice(0, 50));
        expect(Boolean(large.pagination.nextCursor)).toBe(n > 50);
        const first = await list(path + '?limit=1');
        if (n > 1) {
          const next = await list(
            path + '?limit=50&cursor=' + first.pagination.nextCursor,
          );
          expect([...ids(first), ...ids(next)]).toEqual(posts);
          expect(next.pagination.nextCursor).toBeNull();
        }
      },
    );
  });
  it('한 글을 여러 주제에서 찾고, 작성자와 조회자 상태를 구분한다', async () => {
    const [post, b] = await seed(2);
    const [c] = await seed(1, reader, alt);
    await db.query('INSERT INTO post_topics VALUES($1,$2)', [post, alt]);
    await db.query(
      "UPDATE users SET nickname='작가',profile_image_url='https://example.org/avatar' WHERE id=$1",
      [author],
    );
    await change(post, 'like');
    await change(post);
    await db.query(
      "insert into post_comments(id,post_id,user_id,content) select gen_random_uuid(),$1,$2,repeat('가',200) from generate_series(1,3)",
      [post, reader],
    );
    const result = await list(idPath(author));
    expect(ids(result)).toEqual([post, b]);
    expect(ids(await list(byTopic(topic)))).toEqual([post, b]);
    expect(ids(await list(byTopic(alt)))).toEqual([post, c].sort().reverse());
    expect(ids(await list(idPath(reader), guest))).toEqual([c]);
    expect((await list('users/' + author + '/profile')).data.postCount).toBe(2);
    const item = result.data[0];
    expect(item).toMatchObject({
      id: post,
      author: {
        id: author,
        nickname: '작가',
        profileImageUrl: 'https://example.org/avatar',
      },
      likeCount: 1,
      commentCount: 3,
      mediaCount: 1,
      viewer: { isAuthor: false, hasLiked: true, hasBookmarked: true },
    });
    for (const key of [
      'content',
      'media',
      'topics',
      'productTags',
      'bookmarkCount',
      'profileKey',
    ])
      expect(item).not.toHaveProperty(key);
    expect(item.coverMedia).not.toHaveProperty('objectKey');
    expect((await list(idPath(author), owner)).data[0].viewer).toEqual({
      isAuthor: true,
      hasLiked: false,
      hasBookmarked: false,
    });
    const detail = (await list('posts/' + post)).data;
    expect([detail.likeCount, detail.commentCount, detail.media[0].id]).toEqual(
      [item.likeCount, item.commentCount, item.coverMedia.id],
    );
  });
  it('다른 조회 범위의 커서를 차단하고 새 글이 추가돼도 다음 위치를 유지한다', async () => {
    const posts = await seed(4);
    await db.query(
      "UPDATE posts SET created_at=created_at+interval '1 microsecond' WHERE id=$1",
      [posts[3]],
    );
    const first = await list('posts?limit=1');
    expect(ids(first)).toEqual([posts[3]]);
    const cursor = first.pagination.nextCursor;
    for (const route of [idPath(author), brandPath(brand), saved])
      await get(route + '?cursor=' + cursor).expect(400);
    const topicCursor = (await list(byTopic(topic) + '&limit=1')).pagination
      .nextCursor;
    await get(byTopic(alt) + '&cursor=' + topicCursor).expect(400);
    const [fresh] = await seed(1);
    await db.query('update posts set created_at=now() where id=$1', [fresh]);
    expect(ids(await list('posts?cursor=' + cursor))).toEqual(
      posts.slice(0, 3),
    );
    expect(ids(await list('posts?limit=1'))).toEqual([fresh]);
  });

  async function tag(target: string, post: string, count: number, offset = 0) {
    const product = randomUUID();
    await db.query(
      'insert into products(id,brand_id,category_id,name) select $1,$2,id,$3 from product_categories limit 1',
      [product, target, product],
    );
    await db.query(
      `WITH v AS (INSERT INTO product_variants(id,product_id,name,is_default,sort_order)
 select gen_random_uuid(),$1,'test'||n,n=0,n from generate_series(0,$2::int-1)n returning id,sort_order)
 insert into post_product_tags(id,post_id,brand_name,product_name,product_variant_id,sort_order) select gen_random_uuid(),$3,'brand','name',id,sort_order+$4::int from v`,
      [product, count, post, offset],
    );
  }
  const markDeleted = (id: string) =>
    db.query('UPDATE posts SET deleted_at=now(), content=NULL WHERE id=$1', [
      id,
    ]);

  it('삭제한 글은 상세와 목록, 프로필 집계에서 빠지고 기존 커서는 이어진다', async () => {
    const [first, second, last] = await seed(3);
    for (const id of [first, second, last]) await tag(brand, id, 1);
    const page = await list('posts?limit=1');
    await markDeleted(first);
    await markDeleted(second);
    for (const cookie of [owner, guest])
      await get('posts/' + first, cookie).expect(404);
    expect(sign).toHaveBeenCalledTimes(1);
    for (const path of [
      'posts',
      byTopic(topic),
      idPath(author),
      brandPath(brand),
      'posts?cursor=' + page.pagination.nextCursor,
    ]) {
      const result = await list(
        path + (path.includes('?') ? '&' : '?') + 'limit=1',
      );
      expect(ids(result)).toEqual([last]);
      expect(result.pagination.nextCursor).toBeNull();
    }
    expect(
      (await get('users/' + author + '/profile').expect(200)).body.data
        .postCount,
    ).toBe(1);
    await markDeleted(last);
    expect(
      (await get('users/me/profile', owner).expect(200)).body.data.postCount,
    ).toBe(0);
  });

  it('팔로잉에서 만료된 세션과 DB 미설정을 구분한다', async () => {
    const session = await app.get(SessionPort).issue(empty);
    await db.query(
      'UPDATE user_sessions SET expires_at=now() WHERE user_id=$1',
      [empty],
    );
    await get(following, 'cosmetic_session=' + session.sessionId).expect(401);
    const configured = jest.replaceProperty(
      app.get(Database),
      'configured',
      false,
    );
    try {
      await get(following).expect(503);
    } finally {
      configured.restore();
    }
  });

  it('팔로잉 커서를 세션 회원과 목록에 한정한다', async () => {
    await seed(2);
    await follow(author);
    const cursor = (await list(following + '?limit=1')).pagination.nextCursor;
    const home = (await list('posts?limit=1')).pagination.nextCursor;
    for (const req of [
      () => get(following + '?cursor=invalid'),
      () => get(following + '?cursor=' + home),
      () => get(following + '?cursor=' + cursor, owner),
      () => get('posts?cursor=' + cursor),
      () => get(saved + '?cursor=' + cursor),
    ]) {
      const result = await req().expect(400);
      expect(result.body.error.code).toBe('POST_LIST_CURSOR_INVALID');
    }
  });

  it('역방향과 내 글을 제외하고 맞팔·재팔로우한 작성자의 과거 글을 작성순으로 섞는다', async () => {
    const [c, a] = await seed(2);
    const [b] = await seed(1, empty);
    await seed(1, reader);
    await db.query(
      "UPDATE posts SET created_at=created_at + interval '1 microsecond' WHERE id=$1",
      [b],
    );
    await db.query(
      "UPDATE posts SET created_at=created_at + interval '2 microseconds' WHERE id=$1",
      [c],
    );
    await follow(reader, 'put', owner);
    await follow(empty);
    expect(ids(await list(following))).toEqual([b]);
    await follow(author);
    await change(a);
    await change(a, 'like');
    const page = await list(following + '?limit=2');
    expect(ids(page)).toEqual([c, b]);
    const next = following + '?cursor=' + page.pagination.nextCursor;
    expect(ids(await list(next))).toEqual([a]);
    await follow(author, 'delete');
    expect(await list(next)).toEqual({
      data: [],
      pagination: { nextCursor: null },
    });
    expect(ids(await list(following))).toEqual([b]);
    expect(ids(await list(saved))).toEqual([a]);
    await follow(author);
    const restored = await list(following);
    expect(ids(restored)).toEqual([c, b, a]);
    expect(restored.data[2].viewer).toEqual({
      isAuthor: false,
      hasLiked: true,
      hasBookmarked: true,
    });
    await change(b);
    await markDeleted(b);
    expect(ids(await list(next))).toEqual([a]);
    expect(ids(await list(following))).toEqual([c, a]);
    expect((await list(saved)).data).toContainEqual(
      expect.objectContaining({ postId: b, status: 'DELETED' }),
    );
  });

  it('새 팔로우는 커서보다 오래된 글부터 반영하고 새 글은 새로고침 때 표시한다', async () => {
    const [first, last] = await seed(2);
    const [recent, old] = await seed(2, empty);
    await db.query(
      "UPDATE posts SET created_at=created_at + interval '1 second' WHERE id=$1",
      [first],
    );
    await db.query(
      "UPDATE posts SET created_at=created_at + interval '2 seconds' WHERE id=$1",
      [recent],
    );
    await follow(author);
    const page = await list(following + '?limit=1');
    expect(ids(page)).toEqual([first]);
    await follow(empty);
    const [fresh] = await seed(1);
    await db.query(
      "UPDATE posts SET created_at=created_at + interval '3 seconds' WHERE id=$1",
      [fresh],
    );
    const older = [last, old].sort().reverse();
    expect(
      ids(await list(following + '?cursor=' + page.pagination.nextCursor)),
    ).toEqual(older);
    expect(ids(await list(following))).toEqual([
      fresh,
      recent,
      first,
      ...older,
    ]);
  });

  it('최근 50명 밖의 작성자도 조회하고 공개 글이 없으면 서명하지 않는다', async () => {
    await follow(author);
    await db.query(
      `WITH newer AS (INSERT INTO users(id) SELECT gen_random_uuid() FROM generate_series(1,50) RETURNING id)
      INSERT INTO user_follows(follower_id,followee_id,created_at) SELECT $1,id,now()+interval '1 second' FROM newer`,
      [reader],
    );
    const blank = { data: [], pagination: { nextCursor: null } };
    expect(await list(following)).toEqual(blank);
    expect(sign).not.toHaveBeenCalled();
    const [post] = await seed(1);
    expect(ids(await list(following))).toEqual([post]);
    await markDeleted(post);
    sign.mockClear();
    expect(await list(following)).toEqual(blank);
    expect(sign).not.toHaveBeenCalled();
  });

  it('팔로잉이 64명에서 65명으로 바뀌어도 같은 시각의 글을 중복 없이 이어 본다', async () => {
    const posts = await seed(52);
    await seed(1, reader);
    await follow(author);
    await db.query(
      `WITH extra AS (INSERT INTO users(id) SELECT gen_random_uuid() FROM generate_series(1,63) RETURNING id)
       INSERT INTO user_follows(follower_id, followee_id) SELECT $1,id FROM extra`,
      [reader],
    );
    const first = await list(following + '?limit=50');
    expect(ids(first)).toEqual(posts.slice(0, 50));
    await follow(empty);
    const next = following + '?cursor=' + first.pagination.nextCursor;
    const second = await list(next);
    expect(ids(second)).toEqual(posts.slice(50));
    expect(second.pagination.nextCursor).toBeNull();
    await follow(empty, 'delete');
    expect(ids(await list(next))).toEqual(posts.slice(50));
  });

  it('알림을 꺼도 프로필 미완성 회원의 영상을 표시하고 기존 알림은 읽지 않는다', async () => {
    await follow(empty);
    const [previous] = await seed(1, empty);
    await db.query(
      `INSERT INTO in_app_notifications(recipient_user_id,actor_user_id,type,post_id)
      VALUES($1,$2,'FOLLOWED_USER_POST_PUBLISHED',$3)`,
      [reader, empty, previous],
    );
    await db.query(
      'UPDATE notification_settings SET followed_user_post_enabled=false WHERE user_id=$1',
      [reader],
    );
    try {
      const [video] = await seed(1, empty);
      await db.query(
        `UPDATE media_uploads SET media_type='VIDEO', content_type='video/mp4', duration_ms=5000,
        object_key='post/'||user_id||'/videos/'||id||'.mp4',
        thumbnail_object_key='post/'||user_id||'/thumbnails/'||id||'.jpg'
        WHERE id IN (SELECT media_upload_id FROM post_media WHERE post_id=$1)`,
        [video],
      );
      const page = await list(following);
      expect(page.data).toEqual((await list('posts')).data);
      expect(page.data).toContainEqual(
        expect.objectContaining({
          id: video,
          author: { id: empty, nickname: null, profileImageUrl: null },
          coverMedia: expect.objectContaining({
            mediaType: 'VIDEO',
            thumbnailUrl: 'https://example.org/signed',
          }),
        }),
      );
      expect(
        await db.query(
          'SELECT post_id,read_at FROM in_app_notifications WHERE recipient_user_id=$1',
          [reader],
        ),
      ).toEqual([{ post_id: previous, read_at: null }]);
    } finally {
      await db.query(
        'UPDATE notification_settings SET followed_user_post_enabled=true WHERE user_id=$1',
        [reader],
      );
    }
  });

  it.each([19, 20, 21])(
    '북마크 %i개 중 삭제된 글은 서명 없이 저장 위치와 커서를 유지한다',
    async (count) => {
      const posts = await seed(count);
      await db.query(
        'INSERT INTO post_bookmarks(user_id,post_id) SELECT $1,id FROM posts',
        [reader],
      );
      const before = await list(saved);
      const { postId, bookmarkedAt } = before.data.at(-1);
      await change(postId, 'bookmark', 'put', owner);
      await markDeleted(postId);
      sign.mockClear();
      const after = await list(saved);
      expect(ids(after)).toEqual(posts.slice(0, 20));
      expect(after.data.at(-1)).toEqual({
        postId,
        bookmarkedAt,
        status: 'DELETED',
        post: null,
      });
      expect(after.pagination).toEqual(before.pagination);
      expect((await list(saved, owner)).data).toMatchObject([
        { postId, status: 'DELETED', post: null },
      ]);
      expect(sign).toHaveBeenCalledTimes(after.data.length - 1);
      if (count === 21)
        expect(
          ids(await list(saved + '?cursor=' + before.pagination.nextCursor)),
        ).toEqual(posts.slice(20));
    },
  );

  it('댓글 삭제 후 상세와 여섯 목록의 표시 개수를 함께 갱신한다', async () => {
    await follow(author);
    const [post] = await seed(1);
    await tag(brand, post, 1);
    await change(post);
    const url = '/api/posts/' + post + '/comments';
    const headers = { Cookie: guest, 'X-CSRF-Protection': '1' };
    const created = await request(app.getHttpServer())
      .post(url)
      .set(headers)
      .send({ content: '색상' })
      .expect(201);
    for (const count of [1, 0]) {
      if (!count)
        await request(app.getHttpServer())
          .delete(url + '/' + created.body.data.id)
          .set(headers)
          .expect(204);
      for (const path of [
        'posts',
        byTopic(topic),
        idPath(author),
        brandPath(brand),
        saved,
        following,
      ]) {
        const item = (await list(path)).data[0];
        expect((item.post ?? item).commentCount).toBe(count);
      }
      expect(
        (await get('posts/' + post).expect(200)).body.data.commentCount,
      ).toBe(count);
    }
  });
  it('브랜드 ID로만 연결하고 같은 브랜드 태그 20개와 여러 브랜드를 구분한다', async () => {
    const [a, b, c] = await seed(3);
    await tag(brand, a, 20);
    await tag(brand, b, 1);
    await tag(second, b, 1, 1);
    await db.query(
      'insert into post_product_tags(id,post_id,brand_name,product_name,sort_order) values(gen_random_uuid(),$1,$2,$3,0)',
      [c, brand, '직접'],
    );
    expect(ids(await list(brandPath(brand)))).toEqual([a, b]);
    expect(ids(await list(brandPath(second)))).toEqual([b]);
    const page = await list(brandPath(brand) + '?limit=1');
    expect(
      ids(
        await list(brandPath(brand) + '?cursor=' + page.pagination.nextCursor),
      ),
    ).toEqual([b]);
    await get(
      brandPath(second) + '?cursor=' + page.pagination.nextCursor,
    ).expect(400);
  });
  it('북마크 중복 저장과 재저장, 커서 행 제거, 본인 전용 접근을 검증한다', async () => {
    const [a, b, c] = await seed(3);
    await Promise.all(Array.from({ length: 6 }, () => change(a)));
    await change(b);
    await change(c);
    await change(a);
    const page = await list(saved + '?limit=2');
    expect(ids(page)).toEqual([c, b]);
    expect(page.data[0]).toMatchObject({
      status: 'AVAILABLE',
      postId: c,
      bookmarkedAt: expect.any(String),
      post: { id: c, viewer: { hasBookmarked: true } },
    });
    expect(ids(await list(saved, owner))).toEqual([]);
    await get(saved + '?cursor=' + page.pagination.nextCursor, owner).expect(
      400,
    );
    await Promise.all([change(b, 'bookmark', 'delete'), change(a, 'like')]);
    expect(
      ids(await list(saved + '?cursor=' + page.pagination.nextCursor)),
    ).toEqual([a]);
    await change(b);
    expect(ids(await list(saved))).toEqual([b, c, a]);
    await change(b, 'bookmark', 'put', owner);
    expect(ids(await list(saved, owner))).toEqual([b]);
    await db.query(
      "UPDATE post_bookmarks SET created_at='2026-01-01T01:00:00.000001Z' WHERE user_id=$1",
      [reader],
    );
    await db.query(
      "UPDATE post_bookmarks SET created_at=created_at+interval '1 microsecond' WHERE user_id=$1 AND post_id=$2",
      [reader, c],
    );
    const first = await list(saved + '?limit=1');
    expect(ids(first)).toEqual([c]);
    expect(
      ids(await list(saved + '?cursor=' + first.pagination.nextCursor)),
    ).toEqual([a, b]);
  });
  it('동시 반응 등록·취소와 두 회원 조회에서 수치와 내 반응을 구분한다', async () => {
    const [post] = await seed(1);
    for (let i = 0; i < 4; i++) {
      const [, , ...pages] = await Promise.all([
        change(post, 'like'),
        change(post, 'like', 'delete'),
        ...Array.from({ length: 5 }, () => list('posts')),
      ]);
      for (const page of pages) {
        const item = page.data[0];
        expect(item.likeCount).toBe(Number(item.viewer.hasLiked));
      }
    }
    await Promise.all([change(post, 'like'), change(post)]);
    const [mine, theirs] = await Promise.all([
      list('posts', owner),
      list('posts'),
    ]);
    expect(mine.data[0].viewer).toEqual({
      isAuthor: true,
      hasLiked: false,
      hasBookmarked: false,
    });
    expect(theirs.data[0].viewer).toEqual({
      isAuthor: false,
      hasLiked: true,
      hasBookmarked: true,
    });
  });
  it('커밋 전의 신규 글과 댓글을 숨기며 커밋 후에 반영한다', async () => {
    const [post] = await seed(1);
    const client = await app.get(Database).client.$client.connect();
    const fresh = randomUUID(),
      file = randomUUID();
    try {
      await client.query('BEGIN');
      await client.query(
        "INSERT INTO post_comments(id,user_id,post_id,content) VALUES(gen_random_uuid(),$1,$2,'좋아요')",
        [reader, post],
      );
      await client.query('INSERT INTO posts(id,user_id) VALUES($1,$2)', [
        fresh,
        author,
      ]);
      await client.query('INSERT INTO post_topics VALUES($1,$2)', [
        fresh,
        topic,
      ]);
      await client.query(
        `INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at) VALUES($1,$2,'IMAGE','image/png',100,'tmp',$3,100,100,'ATTACHED',now())`,
        [file, author, 'post/' + author + '/images/' + file + '.png'],
      );
      await client.query(
        'INSERT INTO post_media(id,post_id,media_upload_id,sort_order) VALUES(gen_random_uuid(),$1,$2,0)',
        [fresh, file],
      );
      const before = await list('posts');
      expect(ids(before)).toEqual([post]);
      expect(before.data[0].commentCount).toBe(0);
      await client.query('COMMIT');
      const after = await list('posts');
      expect(ids(after)).toEqual([fresh, post]);
      expect(after.data[1].commentCount).toBe(1);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  it('잘못된 참조가 한 페이지를 넘어도 다음 정상 글을 찾아 대표 사진만 서명한다', async () => {
    const [a, b, c, d, e, f, g] = await seed(7);
    await db.query('delete from post_media where post_id=$1', [a]);
    await db.query(
      "update media_uploads set status='READY' where id in(select media_upload_id from post_media where post_id=$1)",
      [b],
    );
    await db.query(
      'update media_uploads set user_id=$1 where id in(select media_upload_id from post_media where post_id=$2)',
      [reader, c],
    );
    await db.query(
      "update media_uploads set object_key='invalid' where id in(select media_upload_id from post_media where post_id=$1)",
      [d],
    );
    await db.query('update posts set user_id=gen_random_uuid() where id=$1', [
      e,
    ]);
    await follow(author);
    for (const path of ['posts', following]) {
      sign.mockClear();
      const first = await list(path + '?limit=1');
      expect(ids(first)).toEqual([f]);
      expect(sign).toHaveBeenCalledTimes(1);
      expect(
        ids(await list(path + '?cursor=' + first.pagination.nextCursor)),
      ).toEqual([g]);
      sign.mockRejectedValueOnce(new StorageUnavailable());
      await get(path + '?limit=1').expect(503);
    }
    await db.query(
      'insert into post_bookmarks(user_id,post_id) values($1,gen_random_uuid())',
      [reader],
    );
    expect(ids(await list(saved))).toEqual([]);
  });

  it('브랜드 태그 1024개와 1025개에서 정렬·다음 페이지·마지막 글이 일치한다', async () => {
    const posts = await seed(1025);
    const product = randomUUID(),
      variant = randomUUID();
    await db.query(
      'insert into products(id,brand_id,category_id,name) select $1,$2,id,$3 from product_categories limit 1',
      [product, brand, product],
    );
    await db.query(
      "insert into product_variants(id,product_id,name,is_default,sort_order) values($1,$2,'옵션',true,0)",
      [variant, product],
    );
    const tag = (rows: string[]) =>
      db.query(
        `insert into post_product_tags(id,post_id,brand_name,product_name,product_variant_id,sort_order)
 select gen_random_uuid(),id,'브랜드','테스트',$2,0 from unnest($1::uuid[]) id`,
        [rows, variant],
      );
    await tag(posts.slice(0, 1024));
    const path = brandPath(brand) + '?limit=50';
    const first = await list(path);
    expect(ids(first)).toEqual(posts.slice(0, 50));
    await tag(posts.slice(1024));
    expect(ids(await list(path))).toEqual(ids(first));
    const all = ids(first);
    let cursor = first.pagination.nextCursor;
    for (let i = 0; cursor && i < 21; i++) {
      const page = await list(path + '&cursor=' + cursor);
      all.push(...ids(page));
      cursor = page.pagination.nextCursor;
    }
    expect(all).toEqual(posts);
    await markDeleted(posts[0]);
    expect(ids(await list(path))).toEqual(posts.slice(1, 51));
    expect(cursor).toBeNull();
  }, 30000);
  it('좋아요와 댓글이 각각 만 건이어도 글과 수가 중복되지 않는다', async () => {
    const [post] = await seed(1);
    await db.query(
      `WITH members AS (insert into users(id) select gen_random_uuid() from generate_series(1,10000) returning id),
 likes AS (insert into post_likes(post_id,user_id) select $1,id from members)
 insert into post_comments(id,post_id,user_id,content) select gen_random_uuid(),$1,id,'ok' from members`,
      [post],
    );
    const page = await list('posts');
    expect(ids(page)).toEqual([post]);
    expect(page.data[0]).toMatchObject({
      likeCount: 10000,
      commentCount: 10000,
    });
  });
});

// 로컬에서 성능 검증을 요청했을 때에만 대량 데이터를 별도 컨테이너에 생성한다.
if (process.env.POST_LIST_LOAD === '1')
  it('게시글 10만 건의 목록과 동시 조회를 검증한다', runPostListLoad, 300000);
