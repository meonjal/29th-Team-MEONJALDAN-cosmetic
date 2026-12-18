import { auditSql } from '../src/app/integrity';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { PgDialect } from 'drizzle-orm/pg-core';
import request from 'supertest';
import { createModuleApp } from '../src/app/http-app';
import { UserApiModule } from '../src/app/user-api.module';
import { Database } from '../src/app/persistence.module';
import { SessionPort } from '../src/auth/application/outbound/session.port';
import { postgresEnv, testDatabase } from './test-database';
import { postListSql } from '../src/post/infra-persistence/query/post-list-query.adapter';
import { encodePostCursor } from '../src/post/presentation/post-list-cursor';

type PlanNode = {
  'Actual Loops': number;
  'Index Name'?: string;
  Plans?: PlanNode[];
};

function executedIndexes(node: PlanNode): string[] {
  if (!node['Actual Loops']) return [];
  const index = node['Index Name'];
  return [
    ...(index ? [index] : []),
    ...(node.Plans ?? []).flatMap(executedIndexes),
  ];
}

export async function runPostListLoad() {
  // 대량 데이터 전체 참조 감사의 병렬 해시 조인이 Docker 기본 /dev/shm(64MiB)을 초과한다.
  const pg = await new PostgreSqlContainer('postgres:17-alpine')
    .withSharedMemorySize(512 * 1024 * 1024)
    .start();
  const env = process.env;
  process.env = {
    ...env,
    ...postgresEnv(pg),
    STORAGE_PROVIDER: 's3',
    S3_BUCKET: 'test-media',
    AWS_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'testing',
    AWS_SECRET_ACCESS_KEY: 'testing',
    AWS_ENDPOINT_URL_S3: 'http://127.0.0.1:11111',
  };
  try {
    const app = await createModuleApp(UserApiModule, { logger: false });
    try {
      await app.init();
      const database = app.get(Database);
      await testDatabase(database).migrate();
      const pool = database.client.$client;
      async function measurePages() {
        const client = await pool.connect();
        const read = (sessionId: string) => (path: string) =>
          request(app.getHttpServer())
            .get('/api/' + path)
            .set('Cookie', 'cosmetic_session=' + sessionId)
            .expect(200);
        try {
          await client.query(seedSql);
          const [ids] = (
            await client.query(
              `select (select id from members where n=1) viewer, (select id from topics where n=1) hot,(select id from topics where n=2) rare,(select id from labels where n=1) brand,(select id from labels where n=2) sparse`,
            )
          ).rows;
          const { sessionId } = await app.get(SessionPort).issue(ids.viewer);
          const get = read(sessionId);
          const cases = [
            ['latest', 'posts', { kind: 'LATEST' }, 90001],
            [
              'topic',
              'posts?topicId=' + ids.hot,
              { kind: 'TOPIC', id: ids.hot },
              90001,
            ],
            [
              'rareTopic',
              'posts?topicId=' + ids.rare,
              { kind: 'TOPIC', id: ids.rare },
              45500,
            ],
            [
              'author',
              'users/' + ids.viewer + '/posts',
              { kind: 'AUTHOR', id: ids.viewer },
              9001,
            ],
            ['saved', 'users/me/bookmarks', { kind: 'BOOKMARK' }, 90001],
            [
              'brand',
              'brands/' + ids.brand + '/posts',
              { kind: 'BRAND', id: ids.brand },
              90002,
            ],
            [
              'rareBrand',
              'brands/' + ids.sparse + '/posts',
              { kind: 'BRAND', id: ids.sparse },
              45500,
            ],
          ] as const;
          // 1번은 최신 글 1만 건을 쓴 회원이다. 다른 회원은 약 1만 건마다 한 번 등장한다.
          const followingPath = 'users/me/following-posts';
          const followingCases = [];
          for (const [member, count, firstAuthor, depth] of [
            [2, 0, 0, 90001],
            [3, 1, 10000, 80001],
            [4, 1, 1, 9001],
            [5, 50, 9951, 80001],
            [6, 1000, 9001, 90001],
            [1, 9999, 2, 90001],
          ] as const) {
            const viewerId: string = (
              await client.query('SELECT id FROM members WHERE n=$1', [member])
            ).rows[0].id;
            const follows = await client.query(
              `INSERT INTO user_follows(follower_id,followee_id)
               SELECT $1,id FROM members WHERE n BETWEEN $2 AND $3`,
              [viewerId, firstAuthor, firstAuthor + count - 1],
            );
            expect(follows.rowCount).toBe(count);
            const session =
              member === 1
                ? sessionId
                : (await app.get(SessionPort).issue(viewerId)).sessionId;
            followingCases.push([
              firstAuthor === 1 ? 'following1Prolific' : 'following' + count,
              followingPath,
              { kind: 'FOLLOWING' },
              depth,
              viewerId,
              read(session),
            ] as const);
          }
          await client.query('ANALYZE user_follows');
          const allCases = [
            ...cases.map((c) => [...c, ids.viewer, get] as const),
            ...followingCases,
          ];
          for (const deleted of [false, true]) {
            if (deleted) {
              // 희소 주제·브랜드도 500번째마다 등장하므로 별도 순번으로 80%를 지운다.
              const result = await client.query(`
                UPDATE posts p SET deleted_at = now(), content = NULL
                FROM looks l WHERE p.id = l.id AND
                  (CASE WHEN l.n % 500 = 0 THEN l.n / 500 ELSE l.n END) % 5 <> 0
              `);
              expect(result.rowCount).toBe(80160);
              await client.query('ANALYZE posts');
            }
            for (const [
              name,
              path,
              scope,
              n,
              viewerId,
              fetchPage,
            ] of allCases) {
              const [pos] = (
                await client.query(
                  `select id as "postId",to_char(stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') at from looks where n=$1`,
                  [n],
                )
              ).rows;
              for (const after of [undefined, pos]) {
                const cursorScope =
                  scope.kind === 'BOOKMARK' || scope.kind === 'FOLLOWING'
                    ? { ...scope, id: viewerId }
                    : scope;
                const url =
                  path +
                  (after
                    ? (path.includes('?') ? '&' : '?') +
                      'cursor=' +
                      encodePostCursor(cursorScope, after)
                    : '');
                const reference = (
                  await client.query<{
                    id: string;
                    removed: boolean;
                    at: string;
                  }>(
                    `
                SELECT l.id, p.deleted_at IS NOT NULL AS removed,
                  to_char(l.stamp AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at
                FROM looks l
                JOIN posts p ON p.id = l.id
                WHERE l.n > $1 AND ($2 = 'saved' OR p.deleted_at IS NULL)
                  AND ($3::uuid IS NULL OR l.uid IN (
                    SELECT followee_id FROM user_follows WHERE follower_id=$3
                  ))
                  AND CASE $2
                    WHEN 'author' THEN l.n <= 10000
                    WHEN 'topic' THEN l.n % 500 <> 0
                    WHEN 'brand' THEN l.n % 500 <> 0 AND l.n % 2 = 0
                    WHEN 'rareTopic' THEN l.n % 500 = 0
                    WHEN 'rareBrand' THEN l.n % 500 = 0
                    ELSE true END
                ORDER BY l.n LIMIT 21
              `,
                    [
                      after ? n : 0,
                      name,
                      scope.kind === 'FOLLOWING' ? viewerId : null,
                    ],
                  )
                ).rows;
                const expected = reference.slice(0, 20);
                if (scope.kind !== 'FOLLOWING')
                  expect(expected).toHaveLength(20);
                const { sql, params } = new PgDialect().sqlToQuery(
                  postListSql({
                    scope,
                    viewerId,
                    limit: 20,
                    after,
                  }),
                );
                const run = async () =>
                  (
                    await client.query(
                      'EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) ' + sql,
                      params,
                    )
                  ).rows[0]['QUERY PLAN'][0];
                const plan = await run();
                const sqlTimes: number[] = [];
                const times = [];
                for (let i = 0; i <= 20; i++) {
                  const start = performance.now();
                  const { body } = await fetchPage(url);
                  if (i) {
                    times.push(performance.now() - start);
                    if (i <= 5) sqlTimes.push((await run())['Execution Time']);
                  }
                  expect(
                    body.data.map(
                      (r: { postId?: string; id?: string }) => r.postId ?? r.id,
                    ),
                  ).toEqual(expected.map((r) => r.id));
                  if (scope.kind === 'FOLLOWING') {
                    expect(body.pagination.nextCursor).toBe(
                      reference.length > 20
                        ? encodePostCursor(cursorScope, {
                            postId: expected[19].id,
                            at: expected[19].at,
                          })
                        : null,
                    );
                    for (const item of body.data)
                      expect(item.viewer.isAuthor).toBe(false);
                    continue;
                  }
                  if (scope.kind === 'BOOKMARK') {
                    expected.forEach(({ id, removed }, index) => {
                      const row = body.data[index];
                      expect(row.status).toBe(
                        removed ? 'DELETED' : 'AVAILABLE',
                      );
                      if (removed) expect(row.post).toBeNull();
                      else expect(row.post.id).toBe(id);
                    });
                  }
                  const first =
                    body.data[expected.findIndex((row) => !row.removed)];
                  const item = first.post ?? first;
                  expect([
                    item.likeCount,
                    item.commentCount,
                    item.mediaCount,
                    item.viewer.hasBookmarked,
                  ]).toEqual([10, 5, 2, true]);
                }
                console.log(
                  '목록 측정',
                  deleted ? '삭제 후' : '삭제 전',
                  name,
                  after ? 'deep' : 'first',
                  'rows',
                  expected.length,
                  'SQL(ms)',
                  sqlTimes.sort((a, b) => a - b)[2],
                  'HTTP p50(ms)',
                  times.sort((a, b) => a - b)[9].toFixed(1),
                  'HTTP p95(ms)',
                  times[18].toFixed(1),
                  '공유 버퍼 적중 블록',
                  plan.Plan['Shared Hit Blocks'],
                  '공유 버퍼 읽기 블록',
                  plan.Plan['Shared Read Blocks'],
                  '실행한 인덱스',
                  [...new Set(executedIndexes(plan.Plan))].join(','),
                );
              }
            }
          }
          // 조회 측정이 끝난 뒤 한 글에 반응을 집중시켜 삭제 비용과 참조 보존을 확인한다.
          const target = (
            await client.query(
              'SELECT id FROM posts WHERE user_id=$1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1',
              [ids.viewer],
            )
          ).rows[0].id;
          await client.query(
            'INSERT INTO post_bookmarks(post_id,user_id) SELECT $1,id FROM members ON CONFLICT DO NOTHING',
            [target],
          );
          await client.query(
            'INSERT INTO post_likes(post_id,user_id) SELECT $1,id FROM members ON CONFLICT DO NOTHING',
            [target],
          );
          await client.query(
            "INSERT INTO post_comments(id,post_id,user_id,content) SELECT gen_random_uuid(),$1,id,'질문' FROM members",
            [target],
          );
          const start = performance.now();
          await request(app.getHttpServer())
            .delete('/api/posts/' + target)
            .set('Cookie', 'cosmetic_session=' + sessionId)
            .set('X-CSRF-Protection', '1')
            .expect(204);
          console.log(
            '대량 반응 게시글 삭제 HTTP(ms)',
            performance.now() - start,
          );
          const stats = await client.query(
            `SELECT
            (SELECT count(*)::int FROM post_bookmarks WHERE post_id=$1) saved,
            (SELECT count(*)::int FROM post_likes WHERE post_id=$1) likes,
            (SELECT count(*)::int FROM post_comments WHERE post_id=$1) comments,
            (SELECT count(*)::int FROM storage_object_deletions) retired`,
            [target],
          );
          expect(stats.rows).toEqual([
            { saved: 10000, likes: 10000, comments: 10005, retired: 2 },
          ]);
          expect(
            (await client.query(auditSql)).rows.filter(
              (r) => r.violations !== 0,
            ),
          ).toEqual([]);
          // 풀의 다섯 연결을 모두 반환한 상태에서 서로 다른 목록을 섞어 요청한다.
          return {
            get,
            paths: [...cases.map((c) => c[1]), followingPath],
            followingPath,
          };
        } finally {
          client.release();
        }
      }

      const { get, paths, followingPath } = await measurePages();
      for (const batch of [paths, [followingPath]]) {
        let queueMax = 0;
        const timer = setInterval(() => {
          queueMax = Math.max(queueMax, pool.waitingCount);
        }, 1);
        try {
          const concurrency = Array.from({ length: 30 }, async (_, i) => {
            const start = performance.now();
            await get(batch[i % batch.length]);
            return performance.now() - start;
          });
          const results = await Promise.allSettled(concurrency);
          const durations = results
            .flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
            .sort((a, b) => a - b);
          const errors = results.filter((r) => r.status === 'rejected');
          console.log(
            '동시 요청 30개(ms)',
            batch === paths ? 'mixed' : 'following9999',
            {
              errors: errors.length,
              p50: durations[14],
              p95: durations[28],
              max: durations[29],
              queueMax,
            },
          );
          expect(errors).toEqual([]);
          expect(pool.waitingCount).toBe(0);
        } finally {
          clearInterval(timer);
        }
      }
    } finally {
      await app.close();
    }
  } finally {
    process.env = env;
    await pg.stop();
  }
}

// 임시 테이블은 측정용 ID와 시각에만 사용한다. 운영과 같은 인덱스·제약에서 조회한다.
const seedSql = `SET statement_timeout=0;

 CREATE TEMP TABLE members AS SELECT n,gen_random_uuid() id FROM generate_series(1,10000)n;
 INSERT INTO users(id) SELECT id FROM members;
 INSERT INTO notification_settings(user_id) SELECT id FROM members;
 CREATE TEMP TABLE looks AS SELECT n,gen_random_uuid() id,u.id uid,now()-n*interval '1 second' stamp
 FROM generate_series(1,100000)n JOIN (select n i,id from members)u ON u.i=case when n<=10000 then 1 else 2+(n%9999) end;
 INSERT INTO posts(id,user_id,created_at) SELECT id,uid,stamp FROM looks;
 CREATE TEMP TABLE topics AS SELECT row_number() over(order by sort_order) n,id FROM interests;
 INSERT INTO post_topics SELECT l.id,t.id FROM looks l JOIN topics t ON t.n=case when l.n%500=0 then 2 else 1 end;
 CREATE TEMP TABLE files AS SELECT l.*,s,gen_random_uuid() fid FROM looks l CROSS JOIN generate_series(0,1)s;
 INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at)
 SELECT fid,uid,'IMAGE','image/png',128,'temp/'||fid,'post/'||uid||'/images/'||fid||'.png',1200,1500,'ATTACHED',now()+interval '1 day' FROM files;
 INSERT INTO post_media(id,post_id,media_upload_id,sort_order) SELECT gen_random_uuid(),id,fid,s FROM files;
 CREATE TEMP TABLE labels AS SELECT n,gen_random_uuid() id,gen_random_uuid() prod FROM generate_series(1,100)n;
 INSERT INTO brands(id,name,sort_order) SELECT id,'qa'||n,n FROM labels;
 INSERT INTO products(id,brand_id,category_id,name) SELECT prod,id,(select id from product_categories limit 1),'test' FROM labels;
 CREATE TEMP TABLE variants AS SELECT n,s,prod,gen_random_uuid() id FROM labels CROSS JOIN generate_series(0,2)s;
 INSERT INTO product_variants(id,product_id,name,is_default,sort_order) SELECT id,prod,'variant'||s,s=0,s FROM variants;
 INSERT INTO post_product_tags(id,post_id,product_variant_id,brand_name,product_name,sort_order)
 SELECT gen_random_uuid(),l.id,v.id,'qa'||v.n,'test',v.s FROM looks l JOIN variants v ON v.n=case when l.n%500=0 then 2 when l.n%2=0 then 1 else 3+l.n%98 end;
 INSERT INTO post_likes(post_id,user_id) SELECT l.id,m.id FROM looks l CROSS JOIN generate_series(1,10)s JOIN members m ON m.n=1+(l.n+s)%10000;
 INSERT INTO post_comments(id,post_id,user_id,content) SELECT gen_random_uuid(),l.id,m.id,'test' FROM looks l CROSS JOIN generate_series(1,5)s JOIN members m ON m.n=1+(l.n+s)%10000;
 INSERT INTO post_bookmarks(post_id,user_id,created_at) SELECT l.id,m.id,l.stamp FROM looks l CROSS JOIN generate_series(0,2)s JOIN members m ON m.n=case when s=0 then 1 else 2+(l.n+s)%9999 end;
 ANALYZE;`;
