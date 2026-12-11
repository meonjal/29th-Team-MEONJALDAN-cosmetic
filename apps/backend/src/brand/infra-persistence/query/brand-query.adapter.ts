import type { BrandSearch } from '../../application';
import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { searchBrands } from '../../../app/queries.generated';
import type { BrandQueryPort } from '../../application/outbound/brand-query.port';

@Injectable()
export class BrandQueryAdapter implements BrandQueryPort {
  constructor(private readonly reads: Pool) {}
  search(search: BrandSearch) {
    return searchBrands.run(this.reads, {
      query: search.query,
      after_order: search.after?.sortOrder ?? -1,
      after_id: search.after?.id ?? '00000000-0000-0000-0000-000000000000',
      fetch_limit: search.fetchLimit,
    });
  }
}
