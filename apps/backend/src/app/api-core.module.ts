import { Module } from '@nestjs/common';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { transactionalAdapter } from './transaction-retry';
import { ClsModule } from 'nestjs-cls';

import { NotificationModule } from '../notification/notification.module';
import { HealthModule } from '../health/health.module';
import { PersistenceModule } from './persistence.module';

@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
      plugins: [
        new ClsPluginTransactional({
          imports: [PersistenceModule],
          adapter: transactionalAdapter(),
        }),
      ],
    }),
    HealthModule,
    NotificationModule,
  ],
})
export class ApiCoreModule {}
