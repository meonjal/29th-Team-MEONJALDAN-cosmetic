import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { join } from 'node:path';
import {
  auditSql,
  verifyCutover,
  relations,
  removeParent,
  restoreSql,
} from '../src/app/integrity';

describe('참조 무결성 운영 도구', () => {
  let server: StartedPostgreSqlContainer;
  let pool: Pool;
  const audit = async () =>
    (await pool.query(auditSql)).rows.filter((r) => r.violations);
  beforeAll(async () => {
    server = await new PostgreSqlContainer('postgres:17-alpine').start();
    pool = new Pool({ connectionString: server.getConnectionUri() });
    await pool.query(
      'CREATE ROLE cosmetic_svc; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cosmetic_svc',
    );
    await migrate(drizzle(pool), {
      migrationsFolder: join(__dirname, '../db/migrations'),
    });
  }, 120000);
  afterAll(async () => {
    await pool?.end();
    await server?.stop();
  }, 30000);

  it('서비스 역할은 부모 키 변경과 오프라인 삭제를 할 수 없고 잠금·프로필 수정은 가능하다', async () => {
    const client = await pool.connect();
    try {
      await client.query('SET ROLE cosmetic_svc');
      await client.query('SELECT id FROM users FOR SHARE');
      await client.query('UPDATE users SET nickname=NULL WHERE false');
      await client.query('DELETE FROM brands WHERE false');
      await client.query(
        'UPDATE post_comments SET content=NULL,deleted_at=now(),updated_at=now(),version=version+1 WHERE false',
      );
      for (const sql of [
        'UPDATE brands SET id=id WHERE false',
        'UPDATE product_categories SET product_type=product_type WHERE false',
        'DELETE FROM users WHERE false',
        'DELETE FROM post_comments WHERE false',
        'UPDATE post_comments SET post_id=post_id WHERE false',
        'TRUNCATE posts',
        'DELETE FROM post_media WHERE false',
        'UPDATE post_media SET post_id=post_id WHERE false',
        'TRUNCATE post_media',
      ]) {
        await expect(client.query(sql)).rejects.toMatchObject({
          code: '42501',
        });
      }
    } finally {
      await client.query('RESET ROLE');
      client.release();
    }
  });

  it('0020 적용 시 기존 댓글과 본문을 보존하고 삭제 상태와 서비스 권한을 검증한다', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'ALTER TABLE post_comments DROP COLUMN version,DROP COLUMN deleted_at,ALTER COLUMN content SET NOT NULL',
      );
      const id = randomUUID();
      await client.query(
        "INSERT INTO post_comments(id,post_id,user_id,content) VALUES($1,gen_random_uuid(),gen_random_uuid(),'기존')",
        [id],
      );
      await client.query(
        readFileSync(
          join(__dirname, '../db/migrations/0020_post_comment_lifecycle.sql'),
          'utf8',
        ),
      );
      expect(
        (
          await client.query(
            'SELECT version,deleted_at,content FROM post_comments WHERE id=$1',
            [id],
          )
        ).rows,
      ).toEqual([{ version: 1, deleted_at: null, content: '기존' }]);
      await client.query('SET LOCAL ROLE cosmetic_svc');
      await client.query(
        "UPDATE post_comments SET version=version+1,content='수정' WHERE id=$1",
        [id],
      );
      await client.query(
        'UPDATE post_comments SET content=NULL,deleted_at=now() WHERE id=$1',
        [id],
      );
      await expect(
        client.query("UPDATE post_comments SET content='복구' WHERE id=$1", [
          id,
        ]),
      ).rejects.toMatchObject({ constraint: 'post_comments_state_check' });
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
  it('0017 적용 시 위치 없는 기존 태그를 보존하고 0016 전환 검사는 새 컬럼 없이 실행된다', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'ALTER TABLE post_product_tags DROP COLUMN post_media_id, DROP COLUMN x, DROP COLUMN y',
      );
      await client.query("SET LOCAL cosmetic.logical_references='0016-ready'");
      await verifyCutover(client);
      await client.query(
        "INSERT INTO post_product_tags(id,post_id,brand_name,product_name,sort_order) VALUES(gen_random_uuid(),gen_random_uuid(),'브랜드','틴트',0)",
      );
      await client.query(
        readFileSync(
          join(__dirname, '../db/migrations/0017_post_tag_placement.sql'),
          'utf8',
        ),
      );
      const result = await client.query(
        'SELECT product_name,post_media_id,x,y FROM post_product_tags',
      );
      expect(result.rows).toEqual([
        { product_name: '틴트', post_media_id: null, x: null, y: null },
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('기존 DB 전환은 쓰기 중지 확인과 감사 통과가 모두 필요하다', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await expect(verifyCutover(client)).rejects.toThrow('Drain');
      await client.query("SET LOCAL cosmetic.logical_references='0016-ready'");
      await verifyCutover(client);
      const id = randomUUID();
      await client.query(
        'INSERT INTO notification_settings(user_id) VALUES ($1)',
        [id],
      );
      await expect(verifyCutover(client)).rejects.toThrow(
        'Reference audit failed',
      );
      await client.query('INSERT INTO users(id) VALUES ($1)', [id]);
      await verifyCutover(client);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('감사에서 분류 순환, 미디어 소유자, 댓글과 활동의 불일치를 탐지한다', async () => {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        "INSERT INTO product_categories(id,parent_id,name,sort_order,product_type) VALUES ($1,$2,'cycle-a',0,'DEVICE'), ($2,$1,'cycle-b',0,'DEVICE')",
        [randomUUID(), randomUUID()],
      );
      await c.query(
        'INSERT INTO users(id) VALUES(gen_random_uuid()),(gen_random_uuid())',
      );
      await c.query(
        'INSERT INTO posts(id,user_id) SELECT gen_random_uuid(),id FROM users',
      );
      await c.query(
        "INSERT INTO post_comments(id,post_id,user_id,content) SELECT gen_random_uuid(),id,user_id,'test' FROM posts LIMIT 1",
      );
      await c.query(
        "INSERT INTO in_app_notifications(recipient_user_id,actor_user_id,type,post_id,comment_id) SELECT c.user_id,p.user_id,'POST_COMMENTED',p.id,c.id FROM post_comments c JOIN posts p ON c.post_id<>p.id",
      );
      await c.query(
        "INSERT INTO media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at) SELECT gen_random_uuid(),id,'IMAGE','image/png',10,'tmp','obj',10,10,'READY',now()+interval '1 hour' FROM users LIMIT 1",
      );
      await c.query(
        'INSERT INTO post_media(id,post_id,media_upload_id,sort_order) SELECT gen_random_uuid(),p.id,m.id,0 FROM posts p JOIN media_uploads m ON p.user_id<>m.user_id',
      );
      await c.query(
        'UPDATE post_comments SET deleted_at=now(),content=NULL WHERE id IN (SELECT comment_id FROM in_app_notifications)',
      );
      const result = await c.query(auditSql);
      expect(
        result.rows.filter((r) => r.violations).map((r) => r.rule),
      ).toEqual([
        'missing_settings',
        'comment_activity',
        'media_owner',
        'category_cycle',
        'deleted_comment_activity',
      ]);
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });

  it('정상 데이터, 혼합 참조 차단과 정리, 오염 감지', async () => {
    const user = randomUUID(),
      post = randomUUID();
    await pool.query('INSERT INTO users(id) VALUES ($1)', [user]);
    expect(await audit()).toEqual([
      { rule: 'missing_settings', violations: 1 },
    ]);
    await pool.query('INSERT INTO notification_settings(user_id) VALUES ($1)', [
      user,
    ]);
    await pool.query('INSERT INTO posts(id,user_id) VALUES ($1,$2)', [
      post,
      user,
    ]);
    await expect(removeParent(pool, 'users', user)).rejects.toThrow('In use');
    expect(await audit()).toEqual([]);
    await removeParent(pool, 'posts', post);
    await removeParent(pool, 'users', user);
    expect(await audit()).toEqual([]);
    await expect(removeParent(pool, 'users', user)).rejects.toThrow(
      'Parent missing',
    );
    await expect(removeParent(pool, 'not-a-table', user)).rejects.toThrow(
      'Unsupported',
    );
  });

  it('36개 관계 정의와 DB 제약을 대조한다', async () => {
    expect(relations).toHaveLength(36);
    expect(new Set(relations.map((r) => r.name)).size).toBe(36);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      expect(
        (
          await client.query(
            "SELECT FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace",
          )
        ).rowCount,
      ).toBe(0);
      await client.query(restoreSql);
      const actual = (
        await client.query(
          "SELECT conname AS name, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE contype='f' ORDER BY conname",
        )
      ).rows;
      expect(actual).toEqual(
        relations.map(({ name, definition }) => ({ name, definition })),
      );
      const upgrade = readFileSync(
        join(__dirname, '../db/migrations/0016_logical_references.sql'),
        'utf8',
      );
      await client.query('SAVEPOINT before_change');
      await client.query('INSERT INTO users (id) VALUES (gen_random_uuid())');
      await expect(client.query(upgrade)).rejects.toThrow(
        'Missing notification settings',
      );
      await client.query('ROLLBACK TO before_change');
      await client.query(
        'ALTER TABLE posts RENAME CONSTRAINT posts_user_id_users_id_fk TO changed',
      );
      await expect(client.query(upgrade)).rejects.toThrow('Expected the 36');
      await client.query('ROLLBACK TO before_change');
      await client.query(
        'WITH u AS (INSERT INTO users(id) VALUES(gen_random_uuid()) RETURNING id) INSERT INTO notification_settings(user_id,in_app_enabled) SELECT id,false FROM u',
      );
      await client.query(upgrade);
      expect(
        (await client.query("SELECT FROM pg_constraint WHERE contype='f'"))
          .rowCount,
      ).toBe(0);
      expect(
        (
          await client.query(
            'SELECT FROM notification_settings WHERE NOT in_app_enabled',
          )
        ).rowCount,
      ).toBe(1);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  describe('열의 실제 타입만 복제해 각 참조를 독립적으로 손상시킨다', () => {
    beforeAll(async () => {
      const tables = new Set(relations.flatMap((r) => [r.child, r.parent]));
      await pool.query(
        'ALTER SCHEMA public RENAME TO original; CREATE SCHEMA public',
      );
      for (const t of tables)
        await pool.query(
          `CREATE TABLE ${t} AS TABLE original.${t} WITH NO DATA`,
        );
    });
    it.each(relations)('$name', async (r) => {
      const id = randomUUID(),
        childId = randomUUID();
      const composite = r.keys.length === 2;
      const key = r.keys[0];
      const extra = composite ? ',product_type,id' : '';
      const values = composite ? ",'DEVICE',$2" : '';
      await pool.query(
        `INSERT INTO ${r.child} (${key}${extra}) VALUES ($1${values})`,
        composite ? [id, childId] : [id],
      );
      const violations = async () =>
        Number(
          (await pool.query(`SELECT count(*) AS n FROM (${r.violations}) v`))
            .rows[0].n,
        );
      expect(await violations()).toBe(1);
      expect(await audit()).toContainEqual({ rule: r.name, violations: 1 });
      await pool.query(
        `INSERT INTO ${r.parent} (id${composite ? ',product_type' : ''}) VALUES ($1${composite ? ",'COSMETIC'" : ''})`,
        [id],
      );
      if (composite) {
        expect(await violations()).toBe(1);
        await pool.query(
          "UPDATE product_categories SET product_type='DEVICE' WHERE id=$1",
          [id],
        );
      }
      expect(await violations()).toBe(0);
      if (r.action === 'CASCADE') {
        await removeParent(pool, r.parent, id);
        expect((await pool.query(`SELECT FROM ${r.child}`)).rowCount).toBe(0);
      } else {
        await expect(removeParent(pool, r.parent, id)).rejects.toThrow(r.name);
        expect(
          (await pool.query(`SELECT FROM ${r.parent} WHERE id=$1`, [id]))
            .rowCount,
        ).toBe(1);
        expect(
          (await pool.query(`SELECT FROM ${r.child} WHERE ${key}=$1`, [id]))
            .rowCount,
        ).toBe(1);
      }
      await pool.query(
        'TRUNCATE ' + [...new Set([r.parent, r.child])].join(','),
      );
    });
  });
});
