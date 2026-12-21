import { AdminUserQueryModule } from '../user/admin-user-query.module';
import { ProductCatalogModule } from '../product/product-catalog.module';
import { CatalogCategoryModule } from '../product-category/catalog-category.module';
import { PostCommentModule } from '../post-comment/post-comment.module';
import { PostModule } from '../post/post.module';
import { PostMediaModule } from '../post-media/post-media.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { ProductModule } from '../product/product.module';
import { ProductCategoryModule } from '../product-category/product-category.module';
import { Module } from '@nestjs/common';
import { ApiCoreModule } from './api-core.module';
import { PersistenceModule } from './persistence.module';
import { UserModule } from '../user/user.module';
import { AuthModule } from '../auth/auth.module';
import { BrandModule } from '../brand/brand.module';
import { InterestModule } from '../interest/interest.module';
import { AdminBrandController } from '../brand/presentation/admin-brand.controller';
import { BrandController } from '../brand/presentation/brand.controller';
import { AdminInterestController } from '../interest/presentation/admin-interest.controller';
import { InterestController } from '../interest/presentation/interest.controller';

// Keep the shared client's operation order stable for local development and OpenAPI.
@Module({
  imports: [
    PersistenceModule,
    InterestModule,
    BrandModule,
    ProductCategoryModule,
    ProductModule,
  ],
  controllers: [
    AdminInterestController,
    InterestController,
    AdminBrandController,
    BrandController,
  ],
})
class CatalogHttpModule {}

@Module({
  imports: [
    AdminAuthModule,
    AdminUserQueryModule,
    ApiCoreModule,
    CatalogHttpModule,
    UserModule,
    AuthModule,
    PostMediaModule,
    PostModule,
    PostCommentModule,
    ProductCatalogModule,
    CatalogCategoryModule,
  ],
})
export class AppModule {}
