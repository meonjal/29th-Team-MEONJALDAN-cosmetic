import type { Database } from '../src/app/persistence.module';
export function testDatabase(database: Database) {
  const pool = database.write.$client;
  return {
    async query(statement: string, params?: unknown[]) {
      const result = await pool.query(statement, params);
      return result.rows;
    },
  };
}
