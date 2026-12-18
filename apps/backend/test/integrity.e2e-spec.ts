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
    await migrate(drizzle(pool), {
      migrationsFolder: join(__dirname, '../db/migrations'),
    });
  }, 120000);
  afterAll(async () => {
    await pool?.end();
    await server?.stop();
  }, 30000);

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
    const actual = (
      await pool.query(
        "SELECT conname AS name, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE contype='f' ORDER BY conname",
      )
    ).rows;
    expect(actual).toEqual(
      relations.map(({ name, definition }) => ({ name, definition })),
    );
    expect(restoreSql.split('\n')).toHaveLength(36);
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
