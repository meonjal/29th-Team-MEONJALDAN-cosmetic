import { Injectable } from '@nestjs/common';
import {
  SampleNotFound,
  type GetSampleCommand,
  type GetSampleResult,
  type RegisterSampleCommand,
  type RegisterSampleResult,
  type SampleUseCase,
} from './index';
import { SampleQueryPort } from './outbound/sample-query.port';
import { SampleTx } from './sample.tx';

@Injectable()
export class SampleService implements SampleUseCase {
  constructor(
    private readonly tx: SampleTx,
    private readonly queries: SampleQueryPort,
  ) {}

  register(command: RegisterSampleCommand): Promise<RegisterSampleResult> {
    return this.tx.register(command);
  }

  async get(command: GetSampleCommand): Promise<GetSampleResult> {
    const sample = await this.queries.findById(command.id);
    if (!sample) throw new SampleNotFound();
    return sample;
  }
}
