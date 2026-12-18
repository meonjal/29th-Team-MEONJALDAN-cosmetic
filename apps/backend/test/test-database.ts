import { removeParent } from '../src/app/integrity';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { join } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Database } from '../src/app/persistence.module';

export function postgresEnv(postgres: StartedPostgreSqlContainer) {
  return {
    PGHOST: postgres.getHost(),
    PGPORT: String(postgres.getPort()),
    PGDATABASE: postgres.getDatabase(),
    PGUSER: postgres.getUsername(),
    PGPASSWORD: postgres.getPassword(),
    PGPASSWORD_FILE: undefined,
  };
}

export function testDatabase(database: Database) {
  const pool = database.client.$client;
  return {
    removeParent: (table: string, id: string) => removeParent(pool, table, id),
    migrate: () =>
      migrate(database.client, {
        migrationsFolder: join(__dirname, '../db/migrations'),
      }),
    async query(statement: string, params?: unknown[]) {
      const result = await pool.query(statement, params);
      return result.rows;
    },
  };
}
