import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { getSample } from '../../../app/queries.generated';
import type { GetSampleResult } from '../../application';
import type { SampleQueryPort } from '../../application/outbound/sample-query.port';

@Injectable()
export class SampleQueryAdapter implements SampleQueryPort {
  constructor(private readonly reads: Pool) {}

  findById(id: string): Promise<GetSampleResult | null> {
    return getSample.run(this.reads, { id });
  }
}
