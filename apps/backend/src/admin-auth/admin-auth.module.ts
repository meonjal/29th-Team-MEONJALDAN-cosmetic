import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PersistenceModule } from '../app/persistence.module';
import { AdminModule } from '../admin/admin.module';
import { AdminAuthUseCase } from './application';
import {
  HistoryPort,
  SessionPort,
  PasswordHasherPort,
} from './application/outbound/auth.port';
import { AdminAuthService } from './application/auth.service';
import { AdminAuthTx } from './application/auth.tx';
import { Argon2Adapter } from './infra-external/argon2.adapter';
import { SessionAdapter } from './infra-persistence/command/session.adapter';
import { HistoryAdapter } from './infra-persistence/query/history.adapter';
import {
  AdminController,
  AdminAuthController,
} from './presentation/admin.controller';
import { AdminGuard } from './presentation/admin.guard';
@Module({
  imports: [PersistenceModule, AdminModule],
  controllers: [AdminAuthController, AdminController],
  providers: [
    { provide: APP_GUARD, useClass: AdminGuard },
    AdminAuthTx,
    { provide: AdminAuthUseCase, useClass: AdminAuthService },
    { provide: PasswordHasherPort, useClass: Argon2Adapter },
    { provide: SessionPort, useClass: SessionAdapter },
    { provide: HistoryPort, useClass: HistoryAdapter },
  ],
  exports: [AdminAuthUseCase],
})
export class AdminAuthModule {}
