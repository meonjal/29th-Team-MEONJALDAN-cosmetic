import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { listInterests } from '../../../app/queries.generated';
import type { InterestQueryPort } from '../../application/outbound/interest-query.port';

@Injectable()
export class InterestQueryAdapter implements InterestQueryPort {
  constructor(private readonly reads: Pool) {}
  async list(offset: number, limit: number) {
    const rows = await listInterests.run(this.reads, {
      start_offset: offset,
      page_size: limit,
    });
    const items = rows.flatMap(({ id, name, sortOrder }) =>
      id !== null && name !== null && sortOrder !== null
        ? [{ id, name, sortOrder }]
        : [],
    );
    return { items, total: Number(rows[0].total) };
  }
}
