import { ApiHttpException } from './http/error-response';
import {
  Injectable,
  Logger,
  Module,
  type CanActivate,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { Pool, DatabaseError } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm';

export type WriteAdapter = TransactionalAdapterDrizzleOrm<NodePgDatabase>;

export function constraintName(error: unknown, code: string) {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof DatabaseError && cause.code === code
    ? cause.constraint
    : undefined;
}

function connect(connectionString?: string) {
  const file = process.env.PGPASSWORD_FILE;
  const serviceAccount =
    !connectionString &&
    !process.env.OPENAPI_OUTPUT &&
    (file || process.env.PGPASSWORD);
  const pool = new Pool({
    connectionString,
    ...(serviceAccount && {
      host: process.env.PGHOST || 'postgres',
      database: process.env.PGDATABASE || 'cosmetic',
      user: process.env.PGUSER || 'cosmetic_svc',
      password: file
        ? readFileSync(file, 'utf8').trim()
        : process.env.PGPASSWORD,
    }),
    max: 5,
    application_name: 'cosmetic-backend',
    statement_timeout: 5000,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', () =>
    Logger.error('DB 유휴 연결이 종료됐습니다.', '데이터베이스 연결'),
  );
  return drizzle(pool);
}

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly url = process.env.OPENAPI_OUTPUT
    ? undefined
    : process.env.DATABASE_URL;
  readonly configured = Boolean(
    !process.env.OPENAPI_OUTPUT &&
    (this.url || process.env.PGPASSWORD_FILE || process.env.PGPASSWORD),
  );
  readonly write = connect(this.url);
  readonly read = connect(process.env.READ_DATABASE_URL || this.url);

  async isReady() {
    if (!this.configured) return false;
    const results = await Promise.all(
      [this.write, this.read].map(async (db, index) => {
        const {
          rows: [row],
        } = await db.execute<{ role: string; db: string }>(
          sql`select current_user as role, current_database() as db`,
        );
        if (this.url || (index === 1 && process.env.READ_DATABASE_URL)) {
          return Boolean(row?.role && row.db);
        }
        return (
          row?.role === (process.env.PGUSER || 'cosmetic_svc') &&
          row.db === (process.env.PGDATABASE || 'cosmetic')
        );
      }),
    );
    return results.every(Boolean);
  }

  async onApplicationShutdown() {
    await Promise.all([this.read.$client.end(), this.write.$client.end()]);
  }
}

@Injectable()
export class DatabaseGuard implements CanActivate {
  constructor(private readonly database: Database) {}

  canActivate(): boolean {
    if (!this.database.configured)
      throw new ApiHttpException(
        503,
        'DATABASE_UNAVAILABLE',
        'DB 연결이 필요합니다.',
      );
    return true;
  }
}

@Module({
  providers: [
    Database,
    {
      provide: NodePgDatabase,
      inject: [Database],
      useFactory: (db: Database) => db.write,
    },
  ],
  exports: [Database, NodePgDatabase],
})
export class PersistenceModule {}
