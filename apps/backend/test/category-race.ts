import type { Database } from '../src/app/persistence.module';
import type { Response, Test } from 'supertest';

// 두 HTTP 요청이 지정한 행에서 실제로 대기하는 것을 확인하고 잠금을 해제한다.
export async function raceAtCategory(
  db: Database,
  id: string,
  first: Test,
  second: Test,
): Promise<Response[]> {
  const client = await db.client.$client.connect();
  const waiting = async (pid: number) => {
    for (let n = 0; n < 150; n++) {
      const { rows } = await db.client.$client.query(
        'SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',
        [pid],
      );
      if (rows.length) return rows[0].pid as number;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('분류 잠금 대기를 확인하지 못했습니다.');
  };
  const pending: Promise<Response>[] = [];
  try {
    await client.query('BEGIN');
    const {
      rows: [{ pid }],
    } = await client.query('SELECT pg_backend_pid() AS pid');
    await client.query(
      'SELECT FROM product_categories WHERE id=$1 FOR UPDATE',
      [id],
    );
    pending.push(first.then((r) => r));
    const firstPid = await waiting(pid);
    pending.push(second.then((r) => r));
    await waiting(firstPid);
    await client.query('COMMIT');
    return await Promise.all(pending);
  } finally {
    await client.query('ROLLBACK');
    client.release();
    await Promise.allSettled(pending);
  }
}
