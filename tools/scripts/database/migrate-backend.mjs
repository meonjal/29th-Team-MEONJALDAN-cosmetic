import { readFileSync, readdirSync } from 'node:fs';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

const migrationsFolder = 'apps/backend/db/migrations';
const config = { migrationsFolder };

async function run() {
  const migrations = readMigrationFiles(config);
  const { entries } = JSON.parse(
    readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8'),
  );
  const files = new Set(
    readdirSync(migrationsFolder).filter((name) => name.endsWith('.sql')),
  );
  for (const [i, entry] of entries.entries()) {
    if (
      !files.delete(`${entry.tag}.sql`) ||
      !Number.isSafeInteger(entry.when) ||
      (i > 0 && entry.when <= entries[i - 1].when)
    ) {
      throw new Error('Invalid migration order or duplicate entry');
    }
  }
  if (!entries.length || files.size)
    throw new Error('Missing migration journal entries');

  const password = readFileSync(0, 'utf8').trimEnd();
  if (!password) throw new Error('Empty migration password');
  const client = new Client({
    host: 'postgres',
    port: 5432,
    database: 'cosmetic',
    user: 'cosmetic_adm',
    password,
    connectionTimeoutMillis: 5000,
    statement_timeout: 30000,
    application_name: 'cosmetic-migration',
  });
  await client.connect();
  try {
    // Keep the same session until Drizzle has committed all pending changes.
    const lock = await client.query(
      'SELECT pg_try_advisory_lock(471301) AS acquired',
    );
    if (!lock.rows[0].acquired)
      throw new Error('Another database change is in progress');
    const table = await client.query(
      "SELECT to_regclass('drizzle.__drizzle_migrations') AS name",
    );
    const applied = table.rows[0].name
      ? (
          await client.query(
            'SELECT created_at, hash FROM drizzle.__drizzle_migrations ORDER BY id',
          )
        ).rows
      : [];
    if (
      applied.some(
        (row, i) =>
          migrations[i]?.folderMillis !== Number(row.created_at) ||
          migrations[i]?.hash !== row.hash,
      )
    ) {
      throw new Error(
        'Database history differs from image. Check migration order and checksums.',
      );
    }
    // Never upgrade an existing deployment with an old writer still connected.
    const cutover = entries.findIndex(
      (entry) => entry.tag === '0016_logical_references',
    );
    if (applied.length > 0 && applied.length <= cutover) {
      if (applied.length !== cutover)
        throw new Error('Deploy release 0015 first');
      const { verifyCutover } =
        await import('../../apps/backend/src/app/integrity.ts');
      await verifyCutover(client);
    }
    await migrate(drizzle(client), config);
    console.log(
      `Database migrations applied: ${migrations.length - applied.length}`,
    );
  } finally {
    await client.end();
  }
}

run().catch((error) => {
  // Do not print connection settings or SQL parameters.
  console.error(
    'Migration failed:',
    error.cause?.code ?? error.code ?? error.message.split('\n')[0],
  );
  process.exitCode = 1;
});
