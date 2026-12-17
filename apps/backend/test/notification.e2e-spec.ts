import { WebClient } from '@slack/web-api';
import { ConsoleLogger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { setImmediate as nextTurn } from 'node:timers/promises';
import {
  AlertPublisher,
  AlertSender,
} from '../src/notification/application/alert';
import { AlertLogger } from '../src/notification/infra-external/alert.logger';
import { NotificationModule } from '../src/notification/notification.module';

it('발행은 전송을 기다리지 않고 리스너 실패는 추가 이벤트를 만들지 않는다', async () => {
  const send = jest.fn().mockRejectedValue(new Error('offline'));
  const diagnostics = jest
    .spyOn(ConsoleLogger.prototype, 'error')
    .mockImplementation();
  const app = await Test.createTestingModule({ imports: [NotificationModule] })
    .overrideProvider(AlertSender)
    .useValue({ send })
    .compile();
  try {
    await app.init();
    const alert = {
      level: 'WARN',
      source: 'Test',
      summary: 'timeout',
      occurredAt: new Date().toISOString(),
    } as const;
    await app.get(AlertPublisher).publish(alert);
    expect(send).not.toHaveBeenCalled();
    await nextTurn();
    await nextTurn();
    expect(send).toHaveBeenCalledWith(alert);
    expect(send).toHaveBeenCalledTimes(1);
    expect(diagnostics).toHaveBeenCalledWith('Slack 알림 전송 실패');
  } finally {
    await app.close();
    diagnostics.mockRestore();
  }
});

it.each(['ERROR', 'WARN'] as const)(
  '%s를 공통 알림 채널에 보낸다',
  async (level) => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      SLACK_NOTIFICATION_BOT_TOKEN: 'test-bot',
      SLACK_ALERT_CHANNEL_ID: 'C123',
    });
    const post = jest
      .spyOn(WebClient.prototype, 'apiCall')
      .mockResolvedValue({ ok: true });
    try {
      const app = await Test.createTestingModule({
        imports: [NotificationModule],
      }).compile();
      try {
        await app.init();
        const logger = app.get(AlertLogger);
        const method = level === 'ERROR' ? 'error' : 'warn';
        const consoleLog = jest
          .spyOn(ConsoleLogger.prototype, method)
          .mockImplementation();
        try {
          logger[method]('timeout token=private', 'Catalog');
        } finally {
          consoleLog.mockRestore();
        }
        await nextTurn();
        await nextTurn();
        expect(post).toHaveBeenCalledTimes(1);
        const [api, body] = post.mock.calls[0];
        expect(api).toBe('chat.postMessage');
        expect(body).toMatchObject({
          channel: 'C123',
          text: expect.stringContaining(`· ${level}`),
          blocks: expect.arrayContaining([
            {
              type: 'header',
              text: expect.objectContaining({
                text: expect.stringContaining(`· ${level}`),
              }),
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                verbatim: true,
                text: expect.stringContaining('```timeout [redacted]```'),
              },
            },
            {
              type: 'section',
              text: expect.objectContaining({
                text: expect.stringMatching(
                  /• \*Trace ID\* {2}`[a-f0-9-]{36}`/,
                ),
              }),
            },
          ]),
        });
        expect(JSON.stringify(body)).not.toContain('private');
      } finally {
        await app.close();
      }
    } finally {
      post.mockRestore();
      env.restore();
    }
  },
);
