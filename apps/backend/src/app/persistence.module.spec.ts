import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from './persistence.module';

describe('PostgreSQL 연결 설정', () => {
  const env = process.env;

  afterEach(() => {
    process.env = env;
  });

  it.each(['0', '65536', '5432abc'])('잘못된 PGPORT %s를 거부한다', (port) => {
    process.env = { ...env, PGPORT: port, PGPASSWORD_FILE: undefined };
    expect(() => new Database()).toThrow('PGPORT');
  });

  it('운영 컨테이너에서 Docker Secret을 우선 사용한다', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cosmetic-pg-'));
    const file = join(dir, 'password');
    try {
      writeFileSync(file, 'file-password\n');
      process.env = {
        ...env,
        PGHOST: 'postgres',
        PGPORT: '5432',
        PGDATABASE: 'cosmetic',
        PGUSER: 'cosmetic_svc',
        PGPASSWORD: 'env-password',
        PGPASSWORD_FILE: file,
      };
      const db = new Database();
      try {
        expect(db.configured).toBe(true);
        expect(db.client.$client.options.password).toBe('file-password');
      } finally {
        await db.onApplicationShutdown();
      }
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
