import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminProductCategoryUseCase } from './application';
import { ProductCategoryService } from './application/product-category.service';
import { ProductCategoryTx } from './application/product-category.tx';
import { ProductCategoryCommandPort } from './application/outbound/product-category-command.port';
import { ProductCategoryCommandAdapter } from './infra-persistence/command/product-category-command.adapter';
import { AdminProductCategoryController } from './presentation/admin-product-category.controller';
import { ProductCategoryQueryPort } from './application/outbound/product-category-query.port';
import { ProductCategoryQueryAdapter } from './infra-persistence/query/product-category-query.adapter';
@Module({
  imports: [PersistenceModule],
  controllers: [AdminProductCategoryController],
  providers: [
    ProductCategoryTx,
    { provide: AdminProductCategoryUseCase, useClass: ProductCategoryService },
    {
      provide: ProductCategoryCommandPort,
      useClass: ProductCategoryCommandAdapter,
    },
    {
      provide: ProductCategoryQueryPort,
      useClass: ProductCategoryQueryAdapter,
    },
  ],
})
export class ProductCategoryModule {}
