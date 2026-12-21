import type { INestApplication } from '@nestjs/common';
import { PgDialect } from 'drizzle-orm/pg-core';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import {
  adminUserSql,
  adminUsersSql,
} from '../src/user/infra-persistence/query/admin-user-query.adapter';
import {
  adminUserScope,
  encodeAdminUserCursor,
} from '../src/user/presentation/admin-user-cursor';
import type { AdminUserFilters, UserBoundary } from '../src/user/application';

export async function measureAdminUsers(
  app: INestApplication,
  auth: Record<string, string>,
) {
  const client = await app.get(Database).client.$client.connect();
  try {
    await client.query('SET statement_timeout=60000');
    await client.query(`CREATE TEMP TABLE sample_members AS SELECT n,gen_random_uuid() id FROM generate_series(1,100000) n;
 CREATE UNIQUE INDEX ON sample_members(n);
 INSERT INTO users(id,nickname) SELECT id,'회원'||n FROM sample_members;
 INSERT INTO user_consents(user_id,policy_version,terms_accepted,privacy_accepted,marketing_opt_in,accepted_at)
 SELECT id,'v1',true,true,false,timestamptz '2026-01-01 00:00+09'+n*interval '1 minute' FROM sample_members;
 INSERT INTO social_accounts(user_id,provider,subject) SELECT id,CASE WHEN n%3=0 THEN 'apple' ELSE 'kakao' END,id::text FROM sample_members;
 INSERT INTO posts(id,user_id,content) SELECT gen_random_uuid(),m.id,'활동' FROM sample_members m WHERE n<=10000;
 INSERT INTO post_comments(id,post_id,user_id,content)
 SELECT gen_random_uuid(),p.id,CASE WHEN m.n%10=0 THEN hot.id ELSE m.id END,'댓글'
 FROM sample_members m JOIN sample_members hot ON hot.n=1
 JOIN sample_members author ON author.n=1+m.n%10000 JOIN posts p ON p.user_id=author.id;
 INSERT INTO user_follows(follower_id,followee_id) SELECT m.id,hot.id FROM sample_members m JOIN sample_members hot ON hot.n=1 WHERE m.n>1;
 ANALYZE users; ANALYZE social_accounts; ANALYZE user_consents; ANALYZE post_comments; ANALYZE posts; ANALYZE user_follows;`);
    const {
      rows: [hot, deep],
    } = await client.query(
      `SELECT id AS "userId",to_char(accepted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "joinedAt" FROM sample_members JOIN user_consents ON id=user_id WHERE n IN (1,10000) ORDER BY n`,
    );
    const cases: [string, AdminUserFilters, UserBoundary?][] = [
      ['first', { query: '' }],
      ['deep', { query: '' }, deep],
      ['short', { query: '회' }],
      ['rare', { query: '회원99999' }],
      ['id', { query: '', userId: hot.userId }],
      [
        'combined',
        {
          query: '',
          provider: 'apple',
          joinedFrom: '2026-01-02',
          joinedTo: '2026-01-03',
        },
      ],
      ['detail', { query: '' }],
    ];
    for (const [name, filters, after] of cases) {
      const detail = name === 'detail';
      const sql = detail
        ? adminUserSql(hot.userId)
        : adminUsersSql({ ...filters, after, limit: 21 });
      const { sql: text, params } = new PgDialect().sqlToQuery(sql);
      const plan = await client.query(
        'EXPLAIN (ANALYZE,BUFFERS) ' + text,
        params,
      );
      console.log(name, plan.rows.map((row) => row['QUERY PLAN']).join('\n'));
      const times: number[] = [];
      for (let i = 0; i <= 20; i++) {
        const started = performance.now();
        const result = await request(app.getHttpServer())
          .get('/api/users' + (detail ? '/' + hot.userId : ''))
          .set(auth)
          .query(
            detail
              ? {}
              : {
                  ...filters,
                  cursor: after
                    ? encodeAdminUserCursor(adminUserScope(filters), after)
                    : undefined,
                },
          )
          .expect(200);
        if (i) times.push(performance.now() - started);
        if (name === 'deep')
          expect(result.body.data[0].nickname).toBe('회원9999');
        if (name === 'rare')
          expect(result.body.data[0].nickname).toBe('회원99999');
        if (detail)
          expect(result.body.data).toMatchObject({
            followerCount: 99999,
            postCount: 1,
            commentCount: 10001,
          });
        else
          expect(result.body.data).toHaveLength(
            ['id', 'rare'].includes(name) ? 1 : 20,
          );
      }
      times.sort((a, b) => a - b);
      console.log(
        'member-ms',
        name,
        'p50',
        times[9].toFixed(2),
        'p95',
        times[18].toFixed(2),
      );
    }
  } finally {
    await client.query('RESET statement_timeout');
    client.release();
  }
}
