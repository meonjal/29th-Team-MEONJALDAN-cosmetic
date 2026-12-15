import { eq } from 'drizzle-orm';
import { samples } from '../../../app/schema';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../app/persistence.module';
import type { GetSampleResult } from '../../application';
import type { SampleQueryPort } from '../../application/outbound/sample-query.port';

@Injectable()
export class SampleQueryAdapter implements SampleQueryPort {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<GetSampleResult | null> {
    const [sample] = await this.db.read
      .select()
      .from(samples)
      .where(eq(samples.id, id));
    return sample ?? null;
  }
}
