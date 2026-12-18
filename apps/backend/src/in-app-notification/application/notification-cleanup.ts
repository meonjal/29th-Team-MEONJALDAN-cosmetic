import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { NotificationTx } from './notification.tx';

@Injectable()
export class NotificationCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  constructor(private readonly tx: NotificationTx) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      if (!this.active)
        this.active = this.tx
          .purgeExpired()
          .catch(() =>
            Logger.warn('만료된 인앱 알림 정리를 재시도합니다.', '인앱 알림'),
          )
          .finally(() => {
            this.active = undefined;
          });
    }, 60000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }
}
