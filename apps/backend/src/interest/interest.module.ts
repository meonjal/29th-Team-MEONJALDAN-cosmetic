import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminInterestUseCase, InterestUseCase } from './application';
import { InterestQueryPort } from './application/outbound/interest-query.port';
import { InterestQueryAdapter } from './infra-persistence/query/interest-query.adapter';
import { InterestController } from './presentation/interest.controller';
import { InterestService } from './application/interest.service';
import { InterestTx } from './application/interest.tx';
import { InterestCommandPort } from './application/outbound/interest-command.port';
import { InterestCommandAdapter } from './infra-persistence/command/interest-command.adapter';
import { AdminInterestController } from './presentation/admin-interest.controller';

@Module({
  imports: [PersistenceModule],
  controllers: [AdminInterestController, InterestController],
  providers: [
    InterestTx,
    { provide: AdminInterestUseCase, useClass: InterestService },
    { provide: InterestUseCase, useExisting: AdminInterestUseCase },
    { provide: InterestQueryPort, useClass: InterestQueryAdapter },
    { provide: InterestCommandPort, useClass: InterestCommandAdapter },
  ],
  exports: [AdminInterestUseCase, InterestUseCase],
})
export class InterestModule {}
