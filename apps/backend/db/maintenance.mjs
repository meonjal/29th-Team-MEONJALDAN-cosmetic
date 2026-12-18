import { Pool } from 'pg';
import { auditSql, removeParent, restoreSql } from '../src/app/integrity.ts';

const [action, table, id] = process.argv.slice(2);
if (action === 'restore-sql') {
  console.log(
    "BEGIN;\nSET LOCAL search_path=public, pg_temp;\nSET LOCAL lock_timeout='5s';\n" +
      restoreSql +
      '\nCOMMIT;',
  );
} else {
  if (!process.env.PGDATABASE || !process.env.PGHOST || !process.env.PGUSER)
    throw new Error('Specify PGHOST, PGDATABASE and PGUSER');
  const pool = new Pool({
    max: 1,
    statement_timeout: 60000,
    options: '-c search_path=public,pg_temp',
  });
  try {
    if (action === 'audit') {
      const { rows } = await pool.query(auditSql);
      console.table(rows);
      if (rows.some((row) => row.violations)) process.exitCode = 1;
    } else if (
      action === 'remove' &&
      table &&
      id &&
      process.env.OFFLINE_DATABASE === process.env.PGDATABASE
    ) {
      await removeParent(pool, table, id);
    } else
      throw new Error(
        'Invalid action or missing offline database confirmation',
      );
  } finally {
    await pool.end();
  }
}
