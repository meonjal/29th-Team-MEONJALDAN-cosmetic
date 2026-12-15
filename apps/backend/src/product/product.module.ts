import { StorageModule } from '../storage/storage.module';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { AdminProductUseCase } from './application';
import { ProductService } from './application/product.service';
import { ProductTx } from './application/product.tx';
import { ProductCommandPort } from './application/outbound/product-command.port';
import { ProductCommandAdapter } from './infra-persistence/command/product-command.adapter';
import { AdminProductController } from './presentation/admin-product.controller';

@Module({
  imports: [PersistenceModule, StorageModule],
  controllers: [AdminProductController],
  providers: [
    ProductTx,
    { provide: AdminProductUseCase, useClass: ProductService },
    { provide: ProductCommandPort, useClass: ProductCommandAdapter },
  ],
})
export class ProductModule {}
