import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import type { SampleCommandPort } from '../../application/outbound/sample-command.port';
import type { Sample } from '../../domain/sample';
import { SampleEntity } from './sample.entity';
import { SampleMapper } from './sample.mapper';

@Injectable()
export class SampleCommandAdapter implements SampleCommandPort {
  constructor(
    private readonly host: TransactionHost<TransactionalAdapterTypeOrm>,
  ) {}

  async insert(sample: Sample): Promise<void> {
    await this.host.tx
      .getRepository(SampleEntity)
      .insert(SampleMapper.toEntity(sample));
  }
}
