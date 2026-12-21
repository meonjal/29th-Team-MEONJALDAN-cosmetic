import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminUserQueryUseCase } from './application';
import { AdminUserQueryService } from './application/admin-user-query.service';
import { AdminUserQueryPort } from './application/outbound/admin-user-query.port';
import { AdminUserQueryAdapter } from './infra-persistence/query/admin-user-query.adapter';
import { AdminUserQueryController } from './presentation/admin-user-query.controller';
@Module({
  imports: [PersistenceModule],
  controllers: [AdminUserQueryController],
  providers: [
    { provide: AdminUserQueryUseCase, useClass: AdminUserQueryService },
    { provide: AdminUserQueryPort, useClass: AdminUserQueryAdapter },
  ],
})
export class AdminUserQueryModule {}
