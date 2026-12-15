import { PersistenceModule } from './persistence.module';
import { Module } from '@nestjs/common';
import { ApiCoreModule } from './api-core.module';
import { BrandModule } from '../brand/brand.module';
import { InterestModule } from '../interest/interest.module';
import { AdminBrandController } from '../brand/presentation/admin-brand.controller';
import { AdminInterestController } from '../interest/presentation/admin-interest.controller';

@Module({
  imports: [PersistenceModule, ApiCoreModule, InterestModule, BrandModule],
  controllers: [AdminInterestController, AdminBrandController],
})
export class AdminApiModule {}
