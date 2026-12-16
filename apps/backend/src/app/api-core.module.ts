import { Module } from '@nestjs/common';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm';
import { ClsModule } from 'nestjs-cls';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
          adapter: new TransactionalAdapterDrizzleOrm({
            drizzleInstanceToken: NodePgDatabase,
          }),
        }),
      ],
    }),
    HealthModule,
    NotificationModule,
  ],
})
export class ApiCoreModule {}
