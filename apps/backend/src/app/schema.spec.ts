import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { is } from 'drizzle-orm';
import * as schema from './schema';

it('Drizzle 테이블에 물리 외래키를 다시 추가하지 않는다', () => {
  const tables = Object.values(schema).filter((table) => is(table, PgTable));
  expect(tables.length).toBeGreaterThan(0);
  expect(
    tables.flatMap((table) =>
      getTableConfig(table).foreignKeys.map((key) => key.getName()),
    ),
  ).toEqual([]);
});
