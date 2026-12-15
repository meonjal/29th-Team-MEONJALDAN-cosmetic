import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SampleUseCase } from './application';
import { SampleCommandPort } from './application/outbound/sample-command.port';
import { SampleQueryPort } from './application/outbound/sample-query.port';
import { SampleService } from './application/sample.service';
import { SampleTx } from './application/sample.tx';
import { SampleCommandAdapter } from './infra-persistence/command/sample-command.adapter';
import { SampleQueryAdapter } from './infra-persistence/query/sample-query.adapter';
import { SampleController } from './presentation/sample.controller';

@Module({
  imports: [PersistenceModule],
  controllers: [SampleController],
  providers: [
    SampleTx,
    { provide: SampleUseCase, useClass: SampleService },
    { provide: SampleCommandPort, useClass: SampleCommandAdapter },
    { provide: SampleQueryPort, useClass: SampleQueryAdapter },
  ],
  exports: [SampleUseCase],
})
export class SampleModule {}
