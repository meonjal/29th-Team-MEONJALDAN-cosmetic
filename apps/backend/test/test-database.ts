import { join } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Database } from '../src/app/persistence.module';
export function testDatabase(database: Database) {
  const pool = database.write.$client;
  return {
    migrate: () =>
      migrate(database.write, {
        migrationsFolder: join(__dirname, '../db/migrations'),
      }),
    async query(statement: string, params?: unknown[]) {
      const result = await pool.query(statement, params);
      return result.rows;
    },
  };
}
