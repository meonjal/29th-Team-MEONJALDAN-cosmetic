import { AuthModule } from '../auth/auth.module';
import { Module } from '@nestjs/common';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm';
import { ClsModule } from 'nestjs-cls';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { HealthModule } from '../health/health.module';
import { InterestModule } from '../interest/interest.module';
import { BrandModule } from '../brand/brand.module';
import { SampleModule } from '../sample/sample.module';
import { UserModule } from '../user/user.module';
import { PersistenceModule } from './persistence.module';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
      plugins: [
        new ClsPluginTransactional({
          imports: [PersistenceModule],
          adapter: new TransactionalAdapterDrizzleOrm({
            drizzleInstanceToken: NodePgDatabase,
          }),
        }),
      ],
    }),
    HealthModule,
    InterestModule,
    BrandModule,
    SampleModule,
    UserModule,
    AuthModule,
  ],
})
export class AppModule {}
