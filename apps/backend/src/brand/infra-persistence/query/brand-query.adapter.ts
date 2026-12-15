import { and, sql } from 'drizzle-orm';
import { brands } from '../../../app/schema';
import type { BrandSearch } from '../../application';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import type { BrandQueryPort } from '../../application/outbound/brand-query.port';

@Injectable()
export class BrandQueryAdapter implements BrandQueryPort {
  constructor(private readonly db: Database) {}
  search(search: BrandSearch) {
    const after = search.after;
    return this.db.client
      .select()
      .from(brands)
      .where(
        and(
          sql`strpos(lower(${brands.name}),lower(${search.query}::text)) > 0`,
          after &&
            sql`(${brands.sortOrder},${brands.id}) > (${after.sortOrder},${after.id})`,
        ),
      )
      .orderBy(brands.sortOrder, brands.id)
      .limit(search.fetchLimit);
  }
}
