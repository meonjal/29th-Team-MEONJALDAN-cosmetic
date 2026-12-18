import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import {
  ActivityNotificationUseCase,
  InitializeNotificationSettingsUseCase,
  NotificationInboxUseCase,
} from './application';
import { NotificationTx } from './application/notification.tx';
import { NotificationInboxService } from './application/notification-inbox.service';
import { NotificationCleanup } from './application/notification-cleanup';
import { NotificationCommandPort } from './application/outbound/notification-command.port';
import { NotificationQueryPort } from './application/outbound/notification-query.port';
import { NotificationQueryAdapter } from './infra-persistence/query/notification-query.adapter';
import { NotificationCommandAdapter } from './infra-persistence/command/notification-command.adapter';
import { NotificationController } from './presentation/notification.controller';

@Module({
  imports: [PersistenceModule, SessionModule],
  controllers: [NotificationController],
  providers: [
    NotificationTx,
    NotificationCleanup,
    {
      provide: InitializeNotificationSettingsUseCase,
      useExisting: NotificationTx,
    },
    { provide: ActivityNotificationUseCase, useExisting: NotificationTx },
    { provide: NotificationInboxUseCase, useClass: NotificationInboxService },
    { provide: NotificationCommandPort, useClass: NotificationCommandAdapter },
    { provide: NotificationQueryPort, useClass: NotificationQueryAdapter },
  ],
  exports: [ActivityNotificationUseCase, InitializeNotificationSettingsUseCase],
})
export class InAppNotificationModule {}
