import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';

// 개발 DB와 무관하게 초기 스키마로 쿼리를 검증한다.
const postgres = await new PostgreSqlContainer('postgres:16-alpine').start();
try {
  const url = postgres.getConnectionUri();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(
      await readFile(new URL('./init.sql', import.meta.url), 'utf8'),
    );
    execFileSync(
      'pnpm',
      [
        'exec',
        'reylo',
        'generate',
        'typescript',
        'apps/backend/src/**/infra-persistence/query/sql/*.sql',
        '--out',
        'apps/backend/src/app/queries.generated.ts',
      ],
      {
        env: { ...process.env, DATABASE_URL: url },
        stdio: 'inherit',
      },
    );
  } finally {
    await client.end();
  }
} finally {
  await postgres.stop();
}
