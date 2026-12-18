import { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DatabaseError } from 'pg';

// Only an aborted PostgreSQL transaction can be replayed. Never retry a
// connection error (unknown commit outcome), statement timeout or domain error.
export async function retryAborted<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const cause =
        error instanceof Error && error.cause instanceof DatabaseError
          ? error.cause
          : error;
      if (
        attempt >= 2 ||
        !(cause instanceof DatabaseError) ||
        !['40001', '40P01'].includes(cause.code ?? '')
      )
        throw error;
    }
  }
}

// Tx methods are DB-only. Only replay the outermost unit after rollback,
// never the individual query or an inner savepoint.
export function transactionalAdapter() {
  const adapter = new TransactionalAdapterDrizzleOrm<NodePgDatabase>({
    drizzleInstanceToken: NodePgDatabase,
    defaultTxOptions: { isolationLevel: 'read committed' },
  });
  const create = adapter.optionsFactory;
  adapter.optionsFactory = (db) => {
    const options = create(db);
    return {
      ...options,
      wrapWithTransaction: (...args) =>
        retryAborted(() => options.wrapWithTransaction(...args)),
    };
  };
  return adapter;
}
