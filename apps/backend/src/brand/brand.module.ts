import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminBrandUseCase, BrandUseCase } from './application';
import { BrandQueryPort } from './application/outbound/brand-query.port';
import { BrandQueryAdapter } from './infra-persistence/query/brand-query.adapter';
import { BrandController } from './presentation/brand.controller';
import { BrandService } from './application/brand.service';
import { BrandTx } from './application/brand.tx';
import { BrandCommandPort } from './application/outbound/brand-command.port';
import { BrandCommandAdapter } from './infra-persistence/command/brand-command.adapter';
import { AdminBrandController } from './presentation/admin-brand.controller';

@Module({
  imports: [PersistenceModule],
  controllers: [AdminBrandController, BrandController],
  providers: [
    BrandTx,
    { provide: AdminBrandUseCase, useClass: BrandService },
    { provide: BrandUseCase, useExisting: AdminBrandUseCase },
    { provide: BrandQueryPort, useClass: BrandQueryAdapter },
    { provide: BrandCommandPort, useClass: BrandCommandAdapter },
  ],
  exports: [AdminBrandUseCase, BrandUseCase],
})
export class BrandModule {}
