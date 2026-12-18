import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { StorageModule } from '../storage/storage.module';
import {
  ListCatalogProductsUseCase,
  ListCatalogProductVariantsUseCase,
  GetCatalogProductUseCase,
} from './application';
import { CatalogService } from './application/catalog.service';
import { ProductCatalogQueryPort } from './application/outbound/product-catalog-query.port';
import { ProductCatalogQueryAdapter } from './infra-persistence/query/product-catalog-query.adapter';
import { CatalogController } from './presentation/catalog.controller';
@Module({
  imports: [PersistenceModule, SessionModule, StorageModule],
  controllers: [CatalogController],
  providers: [
    CatalogService,
    { provide: ListCatalogProductsUseCase, useExisting: CatalogService },
    { provide: GetCatalogProductUseCase, useExisting: CatalogService },
    { provide: ListCatalogProductVariantsUseCase, useExisting: CatalogService },
    { provide: ProductCatalogQueryPort, useClass: ProductCatalogQueryAdapter },
  ],
})
export class ProductCatalogModule {}
