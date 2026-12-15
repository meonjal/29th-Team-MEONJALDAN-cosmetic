import { count, sql } from 'drizzle-orm';
import { interests } from '../../../app/schema';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import type { InterestQueryPort } from '../../application/outbound/interest-query.port';

@Injectable()
export class InterestQueryAdapter implements InterestQueryPort {
  constructor(private readonly db: Database) {}
  async list(offset: number, limit: number) {
    const db = this.db.client;
    const totals = db
      .select({ total: count().as('total') })
      .from(interests)
      .as('totals');
    const page = db
      .select()
      .from(interests)
      .orderBy(interests.sortOrder, interests.id)
      .limit(limit)
      .offset(offset)
      .as('page');
    const rows = await db
      .select({
        item: { id: page.id, name: page.name, sortOrder: page.sortOrder },
        total: totals.total,
      })
      .from(totals)
      .leftJoin(page, sql`true`)
      .orderBy(page.sortOrder, page.id);
    return {
      items: rows.flatMap(({ item }) => (item ? [item] : [])),
      total: rows[0].total,
    };
  }
}
