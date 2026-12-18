import { Propagation, TransactionHost } from '@nestjs-cls/transactional';
import { sql } from 'drizzle-orm';
import type { WriteAdapter } from '../src/app/persistence.module';
import { NotificationCommandPort } from '../src/in-app-notification/application/outbound/notification-command.port';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { Database } from '../src/app/persistence.module';
import { UserApiModule } from '../src/app/user-api.module';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import {
  ActivityNotificationUseCase,
  InitializeNotificationSettingsUseCase,
} from '../src/in-app-notification/application';
import { NotificationTx } from '../src/in-app-notification/application/notification.tx';
import { postgresEnv, testDatabase } from './test-database';

describe('회원 인앱 알림', () => {
  const env = process.env;
  const settings = '/api/users/me/notification-settings';
  const inbox = '/api/users/me/notifications';
  const unread = inbox + '/unread-count';
  let app: INestApplication;
  let postgres: StartedPostgreSqlContainer;
  let db: ReturnType<typeof testDatabase>;
  const http = () => request(app.getHttpServer());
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

  async function member() {
    const id = randomUUID();
    await db.query('INSERT INTO users(id) VALUES ($1)', [id]);
    await app.get(InitializeNotificationSettingsUseCase).initialize(id);
    const { sessionId } = await app.get(SessionPort).issue(id);
    return {
      id,
      headers: {
        Cookie: 'cosmetic_session=' + sessionId,
        'X-CSRF-Protection': '1',
      },
    };
  }
  type Member = Awaited<ReturnType<typeof member>>;
  const follow = (a: Member, b: Member) =>
    http()
      .put('/api/users/' + b.id + '/follow')
      .set(a.headers)
      .expect(204);
  const unfollow = (a: Member, b: Member) =>
    http()
      .delete('/api/users/' + b.id + '/follow')
      .set(a.headers)
      .expect(204);
  const patch = (a: Member, body: object) =>
    http().patch(settings).set(a.headers).send(body);
  const list = async (a: Member) =>
    (await http().get(inbox).set(a.headers).expect(200)).body.data;
  const count = (a: Member, total: number) =>
    http()
      .get(unread)
      .set(a.headers)
      .expect(200, { data: { count: total } });
  const read = (a: Member, id: string) =>
    http()
      .put(inbox + '/' + id + '/read')
      .set(a.headers);
  async function post(author: Member) {
    const id = randomUUID();
    await db.query('INSERT INTO posts(id,user_id) VALUES ($1,$2)', [
      id,
      author.id,
    ]);
    return id;
  }

  it('삭제된 글의 반응과 새 글 알림만 숨기고 읽음과 추가 기록을 거절한다', async () => {
    const author = await member();
    const actor = await member();
    await follow(actor, author);
    const [follower] = await list(author);
    const postId = await post(author);
    const published = {
      type: 'FOLLOWED_USER_POST_PUBLISHED' as const,
      actorUserId: author.id,
      postId,
    };
    await app.get(ActivityNotificationUseCase).record(published);
    await http()
      .put('/api/posts/' + postId + '/like')
      .set(actor.headers)
      .expect(204);
    await http()
      .post('/api/posts/' + postId + '/comments')
      .set(actor.headers)
      .send({ content: '댓글' })
      .expect(201);
    const reactions = (await list(author)).filter(
      (item: { postId: string | null }) => item.postId === postId,
    );
    expect(reactions).toHaveLength(2);
    const [publication] = await list(actor);
    await count(author, 3);
    await count(actor, 1);

    await db.query('UPDATE posts SET deleted_at=now() WHERE id=$1', [postId]);

    expect(await list(author)).toEqual([follower]);
    expect(await list(actor)).toEqual([]);
    await count(author, 1);
    await count(actor, 0);
    for (const item of reactions) await read(author, item.id).expect(404);
    await read(actor, publication.id).expect(404);
    await read(author, follower.id).expect(204);
    await expect(
      app.get(ActivityNotificationUseCase).record(published),
    ).rejects.toThrow('알림 활동의 참조가 올바르지 않습니다.');
    expect(
      await db.query(
        'SELECT id FROM in_app_notifications WHERE post_id=$1 AND read_at IS NULL',
        [postId],
      ),
    ).toHaveLength(3);
  });

  it.each([true, false])(
    '알림 읽음과 원글 삭제는 먼저 잠근 순서로 처리한다 (삭제 먼저 %s)',
    async (deleteFirst) => {
      const author = await member();
      const actor = await member();
      const postId = await post(author);
      await http()
        .put('/api/posts/' + postId + '/like')
        .set(actor.headers)
        .expect(204);
      const [item] = await list(author);
      const host = app.get<TransactionHost<WriteAdapter>>(TransactionHost);
      let waiting!: Promise<unknown>;
      await host.withTransaction(async () => {
        if (deleteFirst) {
          await host.tx.execute(
            sql`UPDATE posts SET deleted_at=now() WHERE id=${postId}`,
          );
          waiting = host.withTransaction(Propagation.RequiresNew, () =>
            app.get(NotificationCommandPort).read(author.id, item.id),
          );
        } else {
          expect(
            await app.get(NotificationCommandPort).read(author.id, item.id),
          ).toBe(true);
          waiting = db.query('UPDATE posts SET deleted_at=now() WHERE id=$1', [
            postId,
          ]);
        }
        const deadline = Date.now() + 3500;
        while (Date.now() < deadline) {
          const result = await host.tx.execute(
            sql`SELECT 1 FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`,
          );
          if (result.rows.length) return;
        }
        throw new Error('두 번째 작업의 잠금 대기 없음');
      });
      const result = await waiting;
      if (deleteFirst) expect(result).toBe(false);
      await count(author, 0);
      expect(
        await db.query(
          'SELECT read_at IS NULL AS unread FROM in_app_notifications WHERE id=$1',
          [item.id],
        ),
      ).toEqual([{ unread: deleteFirst }]);
    },
    10000,
  );

  it('다른 회원의 글을 행위자 본인 글로 전달해도 알림을 만들지 않는다', async () => {
    const a = await member(),
      b = await member();
    await follow(b, a);
    await expect(
      app.get(ActivityNotificationUseCase).record({
        type: 'FOLLOWED_USER_POST_PUBLISHED',
        actorUserId: a.id,
        postId: await post(b),
      }),
    ).rejects.toThrow();
    await count(b, 0);
  });

  it('설정 누락 수신자만 건너뛰고 나머지 팔로워에게 새 글을 알린다', async () => {
    const author = await member(),
      a = await member(),
      b = await member();
    await follow(a, author);
    await follow(b, author);
    await db.query('DELETE FROM notification_settings WHERE user_id=$1', [
      a.id,
    ]);
    await app.get(ActivityNotificationUseCase).record({
      type: 'FOLLOWED_USER_POST_PUBLISHED',
      actorUserId: author.id,
      postId: await post(author),
    });
    await count(a, 0);
    await count(b, 1);
  });

  it('전체와 유형별 스위치 32개 조합을 실제 활동별 수신 결과와 대조한다', async () => {
    const actor = await member();
    const recipients = [];
    for (let i = 0; i < 32; i++) {
      const a = await member();
      const choices = {
        inAppEnabled: !!(i & 1),
        postLikeEnabled: !!(i & 2),
        postCommentEnabled: !!(i & 4),
        newFollowerEnabled: !!(i & 8),
        followedUserPostEnabled: !!(i & 16),
      };
      await patch(a, { version: 1, ...choices }).expect(200, {
        data: { ...choices, version: i === 31 ? 1 : 2 },
      });
      const id = await post(a);
      await http()
        .put('/api/posts/' + id + '/like')
        .set(actor.headers)
        .expect(204);
      await http()
        .post('/api/posts/' + id + '/comments')
        .set(actor.headers)
        .send({ content: '댓글' })
        .expect(201);
      await follow(actor, a);
      await follow(a, actor);
      recipients.push({ a, choices });
    }
    await app.get(ActivityNotificationUseCase).record({
      type: 'FOLLOWED_USER_POST_PUBLISHED',
      actorUserId: actor.id,
      postId: await post(actor),
    });
    for (const { a, choices } of recipients) {
      const expected = choices.inAppEnabled
        ? [
            ...(choices.postLikeEnabled ? ['POST_LIKED'] : []),
            ...(choices.postCommentEnabled ? ['POST_COMMENTED'] : []),
            ...(choices.newFollowerEnabled ? ['NEW_FOLLOWER'] : []),
            ...(choices.followedUserPostEnabled
              ? ['FOLLOWED_USER_POST_PUBLISHED']
              : []),
          ]
        : [];
      expect(
        (await list(a)).map((row: { type: string }) => row.type).sort(),
      ).toEqual(expected.sort());
      await count(a, expected.length);
    }
  }, 30000);

  it('전체 OFF 동안의 활동은 나중에 생성하지 않고 기존 알림과 개별 선택은 유지한다', async () => {
    const a = await member(),
      b = await member(),
      c = await member();
    await follow(b, a);
    await patch(a, { version: 1, inAppEnabled: false }).expect(200);
    await patch(a, { version: 2, postLikeEnabled: false }).expect(200);
    await follow(c, a);
    const result = await patch(a, { version: 3, inAppEnabled: true }).expect(
      200,
    );
    expect(result.body.data).toMatchObject({
      version: 4,
      postLikeEnabled: false,
      newFollowerEnabled: true,
    });
    await follow(c, a);
    expect(await list(a)).toEqual([
      expect.objectContaining({ actorUserId: b.id }),
    ]);
    await count(a, 1);
  });
  it('같은 버전으로 동시 변경하면 하나만 저장하고 재조회할 수 있다', async () => {
    const a = await member();
    const results = await Promise.all([
      patch(a, { version: 1, inAppEnabled: false }),
      patch(a, { version: 1, postLikeEnabled: false }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe(
      'NOTIFICATION_SETTINGS_CONFLICT',
    );
    const saved = results.find((r) => r.status === 200)?.body.data;
    expect(saved.version).toBe(2);
    await http().get(settings).set(a.headers).expect(200, { data: saved });
    await patch(a, saved).expect(200, { data: saved });
  });
  it.each([
    {},
    { version: 1 },
    { version: 0, inAppEnabled: true },
    { version: 1.5, inAppEnabled: true },
    { version: Number.MAX_SAFE_INTEGER + 1, inAppEnabled: true },
    { version: 1, newFollowerEnabled: null },
    { version: 1, postLikeEnabled: 'false' },
    { version: 1, pushEnabled: true },
    { version: 1, userId: randomUUID(), inAppEnabled: false },
  ])('잘못된 설정 변경을 거절한다 %j', async (body) => {
    const a = await member();
    await patch(a, body).expect(400);
    expect((await http().get(settings).set(a.headers)).body.data.version).toBe(
      1,
    );
  });
  it('본인 활동과 북마크는 제외하고 중복 좋아요와 별개의 댓글을 구분한다', async () => {
    const a = await member(),
      b = await member();
    const id = await post(a),
      url = '/api/posts/' + id;
    await http()
      .put(url + '/like')
      .set(a.headers)
      .expect(204);
    await http()
      .put(url + '/bookmark')
      .set(b.headers)
      .expect(204);
    await http()
      .post(url + '/comments')
      .set(a.headers)
      .send({ content: '나' })
      .expect(201);
    await count(a, 0);
    for (let i = 0; i < 2; i++) {
      await http()
        .put(url + '/like')
        .set(b.headers)
        .expect(204);
      await http()
        .post(url + '/comments')
        .set(b.headers)
        .send({ content: '같은 문구' })
        .expect(201);
    }
    await count(a, 3);
    await http()
      .delete(url + '/like')
      .set(b.headers)
      .expect(204);
    const items = await list(a);
    expect(items).toHaveLength(2);
    expect(items[0].commentId).not.toBe(items[1].commentId);
    await db.removeParent('post_comments', items[0].commentId);
    await count(a, 1);
    await read(a, items[0].id).expect(404);
    await http()
      .put(url + '/like')
      .set(b.headers)
      .expect(204);
    await count(a, 2);
  });
  it('동시 팔로우 100건은 하나로 기록하고 취소 후 재등록 시 새 미읽음으로 만든다', async () => {
    const a = await member(),
      b = await member();
    await Promise.all(Array.from({ length: 100 }, () => follow(a, b)));
    await count(b, 1);
    const [item] = await list(b);
    expect(item).toMatchObject({
      type: 'NEW_FOLLOWER',
      actorUserId: a.id,
      readAt: null,
    });
    await read(a, item.id).expect(404);
    await count(b, 1);
    await read(b, item.id).expect(204, '');
    const [first] = await list(b);
    expect(first.readAt).toEqual(expect.any(String));
    await read(b, item.id).expect(204);
    expect(await list(b)).toEqual([first]);
    await count(b, 0);
    await unfollow(a, b);
    await unfollow(a, b);
    expect(await list(b)).toEqual([]);
    await read(b, item.id).expect(404);
    await follow(a, b);
    expect((await list(b))[0].id).not.toBe(item.id);
    await count(b, 1);
    await db.removeParent('users', a.id);
    await count(b, 0);
    expect(
      await db.query('SELECT * FROM notification_settings WHERE user_id=$1', [
        a.id,
      ]),
    ).toEqual([]);
  }, 30000);
  it('인증, CSRF, 알림 ID와 커서 및 페이지 크기를 검증한다', async () => {
    const a = await member();
    for (const path of [settings, inbox, unread])
      await http().get(path).expect(401);
    await http()
      .patch(settings)
      .set('Cookie', a.headers.Cookie)
      .send({ version: 1, inAppEnabled: false })
      .expect(403);
    await http()
      .put(inbox + '/' + randomUUID() + '/read')
      .set('Cookie', a.headers.Cookie)
      .expect(403);
    await read(a, 'invalid').expect(400);
    await read(a, randomUUID()).expect(404);
    for (const query of [
      'limit=0',
      'limit=101',
      'limit=1.5',
      'cursor=',
      'cursor=xxx',
      'cursor=' + 'a'.repeat(2049),
    ])
      await http()
        .get(inbox + '?' + query)
        .set(a.headers)
        .expect(400);
  });
  it('같은 시각 101건을 기본 20개, 최대 100개와 마지막 1개로 중복 없이 조회한다', async () => {
    const a = await member();
    await db.query(
      `WITH actors AS (INSERT INTO users(id) SELECT gen_random_uuid() FROM generate_series(1,101) RETURNING id)
    INSERT INTO in_app_notifications(recipient_user_id,actor_user_id,type) SELECT $1,id,'NEW_FOLLOWER' FROM actors`,
      [a.id],
    );
    expect(await list(a)).toHaveLength(20);
    const first = await http()
      .get(inbox + '?limit=100')
      .set(a.headers)
      .expect(200);
    expect(first.body.data).toHaveLength(100);
    const last = await http()
      .get(inbox)
      .query({ limit: 1, cursor: first.body.pagination.nextCursor })
      .set(a.headers)
      .expect(200);
    expect(last.body.data).toHaveLength(1);
    expect(last.body.pagination.nextCursor).toBeNull();
    expect(
      new Set([...first.body.data, ...last.body.data].map((item) => item.id))
        .size,
    ).toBe(101);
    await count(a, 101);
  });
  it('같은 DB 시각에서 만료 1밀리초 전까지만 읽을 수 있다', async () => {
    const a = await member(),
      b = await member();
    await follow(b, a);
    const [item] = await list(a);
    const host = app.get<TransactionHost<WriteAdapter>>(TransactionHost);
    const commands = app.get(NotificationCommandPort);
    await host.withTransaction(async () => {
      for (const ms of [1, 0, -1]) {
        await host.tx.execute(
          sql`UPDATE in_app_notifications SET created_at=now()::timestamptz(3)-interval '720 hours'+${ms}::int*interval '1 millisecond' WHERE id=${item.id}`,
        );
        expect(await commands.read(a.id, item.id)).toBe(ms === 1);
      }
    });
  });
  it('설정 누락은 조회나 변경으로 초기화하지 않는다', async () => {
    const a = await member();
    await db.query('DELETE FROM notification_settings WHERE user_id=$1', [
      a.id,
    ]);
    await http().get(settings).set(a.headers).expect(500);
    await patch(a, { version: 1, inAppEnabled: false }).expect(500);
    expect(
      await db.query('SELECT 1 FROM notification_settings WHERE user_id=$1', [
        a.id,
      ]),
    ).toEqual([]);
  });
  it('30일 만료 전후에 목록, 집계, 읽음과 정리가 같은 기준을 따른다', async () => {
    const a = await member(),
      b = await member(),
      c = await member();
    await follow(b, a);
    await follow(c, a);
    await db.query(
      "UPDATE in_app_notifications SET created_at=now()-interval '720 hours' + CASE WHEN actor_user_id=$2 THEN interval '1 minute' ELSE interval '0' END WHERE recipient_user_id=$1",
      [a.id, b.id],
    );
    const [expired] = await db.query(
      'SELECT id FROM in_app_notifications WHERE recipient_user_id=$1 AND actor_user_id=$2',
      [a.id, c.id],
    );
    await count(a, 1);
    expect(await list(a)).toEqual([
      expect.objectContaining({ actorUserId: b.id }),
    ]);
    await read(a, expired.id).expect(404);
    await app.get(NotificationTx).purgeExpired();
    expect(
      await db.query(
        'SELECT id FROM in_app_notifications WHERE recipient_user_id=$1',
        [a.id],
      ),
    ).toHaveLength(1);
  });
  it('알림 저장에 실패하면 팔로우도 롤백한다', async () => {
    const a = await member(),
      b = await member();
    await db.query(
      'ALTER TABLE in_app_notifications RENAME TO unavailable_notifications',
    );
    try {
      await http()
        .put('/api/users/' + b.id + '/follow')
        .set(a.headers)
        .expect(500);
    } finally {
      await db.query(
        'ALTER TABLE unavailable_notifications RENAME TO in_app_notifications',
      );
    }
    expect(
      await db.query('SELECT 1 FROM user_follows WHERE follower_id=$1', [a.id]),
    ).toEqual([]);
    await follow(a, b);
    await count(b, 1);
  });
});
