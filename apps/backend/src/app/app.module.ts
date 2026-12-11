import { AuthModule } from '../auth/auth.module';
import { Module } from '@nestjs/common';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { ClsModule } from 'nestjs-cls';
import { DataSource } from 'typeorm';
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
          adapter: new TransactionalAdapterTypeOrm({
            dataSourceToken: DataSource,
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
