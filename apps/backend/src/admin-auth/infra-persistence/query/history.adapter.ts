import { Injectable } from '@nestjs/common';
import { count, desc, eq } from 'drizzle-orm';
import { Database } from '../../../app/persistence.module';
import { adminLoginHistories as logs } from '../../../app/schema';
import type { HistoryPort } from '../../application/outbound/auth.port';
@Injectable()
export class HistoryAdapter implements HistoryPort {
  constructor(private readonly db: Database) {}
  async list(id: string, limit: number, offset: number) {
    const where = eq(logs.adminId, id);
    const data = await this.db.client
      .select()
      .from(logs)
      .where(where)
      .orderBy(desc(logs.createdAt), desc(logs.id))
      .limit(limit)
      .offset(offset);
    const [{ total }] = await this.db.client
      .select({ total: count() })
      .from(logs)
      .where(where);
    return { data, pagination: { total, limit, offset } };
  }
}
