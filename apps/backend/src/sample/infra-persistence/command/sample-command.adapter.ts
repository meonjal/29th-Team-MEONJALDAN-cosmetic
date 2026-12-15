import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import type { SampleCommandPort } from '../../application/outbound/sample-command.port';
import type { Sample } from '../../domain/sample';
import { samples } from '../../../app/schema';
import { SampleMapper } from './sample.mapper';

@Injectable()
export class SampleCommandAdapter implements SampleCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}

  async insert(sample: Sample): Promise<void> {
    await this.host.tx.insert(samples).values(SampleMapper.toEntity(sample));
  }
}
