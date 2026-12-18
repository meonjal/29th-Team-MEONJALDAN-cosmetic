import { ApiHttpException } from './http/error-response';
import {
  Injectable,
  Logger,
  Module,
  type CanActivate,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { users } from './schema';
import type { PgTable, PgColumn } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { Pool, DatabaseError } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm';

export type WriteAdapter = TransactionalAdapterDrizzleOrm<NodePgDatabase>;

// Keep the row locks until the caller's write transaction commits.
export async function lockReferences(
  tx: NodePgDatabase,
  table: PgTable & { id: PgColumn },
  ids: readonly string[],
) {
  const keys = [...new Set(ids.map((id) => id.toLowerCase()))];
  if (!keys.length) return true;
  const rows = await tx.execute(sql`
    SELECT ${table.id} FROM ${table}
    WHERE ${table.id} = ANY(${sql.param(keys)}::uuid[])
    ORDER BY ${table.id} FOR SHARE`);
  return rows.rowCount === keys.length;
}

// 삭제와 경합한 경우 대기 후 공개 여부까지 다시 검사한다.
export async function lockPublicPost(tx: NodePgDatabase, postId: string) {
  const result = await tx.execute(sql`
    SELECT id FROM posts WHERE id=${postId} AND deleted_at IS NULL FOR SHARE`);
  return result.rowCount === 1;
}

export async function requireUser(tx: NodePgDatabase, userId: string) {
  if (!(await lockReferences(tx, users, [userId])))
    throw new ApiHttpException(
      401,
      'USER_UNAUTHORIZED',
      '사용자 인증이 필요합니다.',
    );
}

export function constraintName(error: unknown, code: string) {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof DatabaseError && cause.code === code
    ? cause.constraint
    : undefined;
}

function connect() {
  const file = process.env.PGPASSWORD_FILE;
  const password = process.env.OPENAPI_OUTPUT
    ? undefined
    : file
      ? readFileSync(file, 'utf8').trim()
      : process.env.PGPASSWORD;
  const port = Number(process.env.PGPORT || '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('PGPORT는 1부터 65535 사이의 정수여야 합니다.');
  const user = process.env.PGUSER || 'cosmetic_svc';
  const database = process.env.PGDATABASE || 'cosmetic';
  const pool = new Pool({
    host: process.env.PGHOST || 'postgres',
    port,
    database,
    user,
    password,
    max: 5,
    application_name: 'cosmetic-backend',
    statement_timeout: 5000,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', () =>
    Logger.error('DB 유휴 연결이 종료됐습니다.', '데이터베이스 연결'),
  );
  return {
    client: drizzle(pool),
    user,
    database,
    configured: Boolean(password),
  };
}

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly connection = connect();
  readonly configured = this.connection.configured;
  readonly client = this.connection.client;

  async isReady() {
    if (!this.configured) return false;
    const {
      rows: [row],
    } = await this.client.execute<{ role: string; db: string }>(
      sql`select current_user as role, current_database() as db`,
    );
    return (
      row?.role === this.connection.user && row.db === this.connection.database
    );
  }

  async onApplicationShutdown() {
    await this.client.$client.end();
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
      useFactory: (db: Database) => db.client,
    },
  ],
  exports: [Database, NodePgDatabase],
})
export class PersistenceModule {}
