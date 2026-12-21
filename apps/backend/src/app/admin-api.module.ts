import { AdminUserQueryModule } from '../user/admin-user-query.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { ProductModule } from '../product/product.module';
import { ProductCategoryModule } from '../product-category/product-category.module';
import { PersistenceModule } from './persistence.module';
import { Module } from '@nestjs/common';
import { ApiCoreModule } from './api-core.module';
import { BrandModule } from '../brand/brand.module';
import { InterestModule } from '../interest/interest.module';
import { AdminBrandController } from '../brand/presentation/admin-brand.controller';
import { AdminInterestController } from '../interest/presentation/admin-interest.controller';

@Module({
  imports: [
    PersistenceModule,
    AdminAuthModule,
    AdminUserQueryModule,
    ApiCoreModule,
    InterestModule,
    BrandModule,
    ProductCategoryModule,
    ProductModule,
  ],
  controllers: [AdminInterestController, AdminBrandController],
})
export class AdminApiModule {}
