import { ConsoleLogger, Injectable } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { setTimeout as delay } from 'node:timers/promises';
import { AlertPublisher, AlertSender, type Alert } from '../application/alert';

const EVENT = 'notification.alert';

@Injectable()
export class EventAlertPublisher implements AlertPublisher {
  constructor(private readonly events: EventEmitter2) {}

  async publish(alert: Alert) {
    this.events.emit(EVENT, alert);
  }
}

@Injectable()
export class AlertListener {
  private readonly diagnostics = new ConsoleLogger('AlertListener');
  private pending = 0;
  private tail = Promise.resolve();

  constructor(private readonly sender: AlertSender) {}

  @OnEvent(EVENT, { async: true })
  async handle(alert: Alert) {
    // 단일 채널의 전송 속도를 제한하고 장애 시 메모리 증가를 막는다.
    if (this.pending >= 30) {
      this.diagnostics.warn('알림 대기 한도 초과로 전송 생략');
      return;
    }
    this.pending++;
    const sent = this.tail
      .then(() => this.sender.send(alert))
      .catch(() => {
        // Nest 전역 Logger를 다시 호출하면 알림이 무한 반복된다.
        this.diagnostics.error('Slack 알림 전송 실패');
      })
      .finally(() => {
        this.pending--;
      });
    this.tail = sent.then(() => delay(1000, undefined, { ref: false }));
    await sent;
  }
}
