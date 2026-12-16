import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AlertLogger } from './infra-external/alert.logger';
import {
  AlertListener,
  EventAlertPublisher,
} from './infra-external/event-emitter';
import { SlackSender } from './infra-external/slack.sender';
import { AlertPublisher, AlertSender } from './application/alert';

@Module({
  imports: [EventEmitterModule.forRoot()],
  providers: [
    AlertLogger,
    AlertListener,
    { provide: AlertPublisher, useClass: EventAlertPublisher },
    {
      provide: AlertSender,
      useFactory: () =>
        new SlackSender(
          process.env.SLACK_NOTIFICATION_BOT_TOKEN?.trim() ?? '',
          process.env.SLACK_ALERT_CHANNEL_ID?.trim() ?? '',
        ),
    },
  ],
  exports: [AlertLogger],
})
export class NotificationModule {}
