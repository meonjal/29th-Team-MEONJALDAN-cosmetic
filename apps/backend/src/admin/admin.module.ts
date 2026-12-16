import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminUseCase } from './application';
import { AdminService } from './application/admin.service';
import {
  AdminCommandPort,
  AdminQueryPort,
} from './application/outbound/admin.port';
import { AdminCommandAdapter } from './infra-persistence/command/admin.adapter';
import { AdminQueryAdapter } from './infra-persistence/query/admin.adapter';
@Module({
  imports: [PersistenceModule],
  providers: [
    { provide: AdminUseCase, useClass: AdminService },
    { provide: AdminCommandPort, useClass: AdminCommandAdapter },
    { provide: AdminQueryPort, useClass: AdminQueryAdapter },
  ],
  exports: [AdminUseCase],
})
export class AdminModule {}
