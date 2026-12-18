import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { ListCatalogProductCategoriesUseCase } from './application';
import { CatalogCategoryService } from './application/catalog-category.service';
import { CatalogCategoryQueryPort } from './application/outbound/catalog-category-query.port';
import { CatalogCategoryQueryAdapter } from './infra-persistence/query/catalog-category-query.adapter';
import { CatalogCategoryController } from './presentation/catalog-category.controller';
@Module({
  imports: [PersistenceModule, SessionModule],
  controllers: [CatalogCategoryController],
  providers: [
    {
      provide: ListCatalogProductCategoriesUseCase,
      useClass: CatalogCategoryService,
    },
    {
      provide: CatalogCategoryQueryPort,
      useClass: CatalogCategoryQueryAdapter,
    },
  ],
})
export class CatalogCategoryModule {}
