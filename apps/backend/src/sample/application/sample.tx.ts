import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Sample } from '../domain/sample';
import type {
  RegisterSampleCommand,
  RegisterSampleResult,
} from './inbound/dto/register-sample.dto';
import { SampleCommandPort } from './outbound/sample-command.port';

@Injectable()
export class SampleTx {
  constructor(private readonly commands: SampleCommandPort) {}

  @Transactional()
  async register(
    command: RegisterSampleCommand,
  ): Promise<RegisterSampleResult> {
    const sample = Sample.register({ id: randomUUID(), name: command.name });
    await this.commands.insert(sample);
    return { id: sample.id };
  }
}
