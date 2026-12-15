import { ApiHttpException } from './http/error-response';
import {
  Injectable,
  Logger,
  Module,
  type CanActivate,
  type OnApplicationShutdown,
} from '@nestjs/common';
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
  const pool = new Pool({
    connectionString,
    max: 5,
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
  readonly configured = Boolean(this.url);
  readonly write = connect(this.url);
  readonly read = connect(process.env.READ_DATABASE_URL || this.url);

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
