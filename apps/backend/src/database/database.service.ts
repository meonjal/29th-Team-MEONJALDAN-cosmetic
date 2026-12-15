import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private pool?: postgres.Sql;

  get sql() {
    if (!this.pool) {
      const file = process.env.PGPASSWORD_FILE;
      const password = file
        ? readFileSync(file, 'utf8').trim()
        : process.env.PGPASSWORD;
      if (!password) throw new Error('Missing PostgreSQL service password');
      this.pool = postgres({
        host: process.env.PGHOST || 'postgres',
        port: Number(process.env.PGPORT || 5432),
        database: process.env.PGDATABASE || 'cosmetic',
        username: process.env.PGUSER || 'cosmetic_svc',
        password,
        max: 5,
        connect_timeout: 3,
        idle_timeout: 30,
        connection: {
          application_name: 'cosmetic-backend',
          statement_timeout: 5000,
        },
      });
    }
    return this.pool;
  }

  async isReady() {
    const [row] = await this
      .sql`SELECT 1 AS probe, current_user AS role, current_database() AS db`;
    return (
      row?.probe === 1 &&
      row.role === (process.env.PGUSER || 'cosmetic_svc') &&
      row.db === (process.env.PGDATABASE || 'cosmetic')
    );
  }

  async onModuleDestroy() {
    await this.pool?.end({ timeout: 3 });
  }
}
