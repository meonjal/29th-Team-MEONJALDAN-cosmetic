import { IntegrityMonitor } from './integrity-monitor';
import { ProductCatalogModule } from '../product/product-catalog.module';
import { CatalogCategoryModule } from '../product-category/catalog-category.module';
import { PostCommentModule } from '../post-comment/post-comment.module';
import { PostModule } from '../post/post.module';
import { PostMediaModule } from '../post-media/post-media.module';
import { PersistenceModule } from './persistence.module';
import { Module } from '@nestjs/common';
import { ApiCoreModule } from './api-core.module';
import { BrandModule } from '../brand/brand.module';
import { InterestModule } from '../interest/interest.module';
import { BrandController } from '../brand/presentation/brand.controller';
import { InterestController } from '../interest/presentation/interest.controller';
import { UserModule } from '../user/user.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    PersistenceModule,
    ApiCoreModule,
    InterestModule,
    BrandModule,
    UserModule,
    AuthModule,
    PostMediaModule,
    PostModule,
    PostCommentModule,
    ProductCatalogModule,
    CatalogCategoryModule,
  ],
  providers: [IntegrityMonitor],
  controllers: [InterestController, BrandController],
})
export class UserApiModule {}
