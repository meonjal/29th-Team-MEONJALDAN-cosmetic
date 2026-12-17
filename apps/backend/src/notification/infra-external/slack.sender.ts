import { WebClient } from '@slack/web-api';
import type { AlertSender, Alert } from '../application/alert';
import { buildSlackAlert } from './slack-alert.template';

export class SlackSender implements AlertSender {
  private readonly client: WebClient;

  constructor(
    token: string,
    private readonly channel: string,
  ) {
    // SDK의 자동 재시도로 인해 다음 알림이 대기하지 않도록 한다.
    this.client = new WebClient(token, {
      timeout: 10_000,
      retryConfig: { retries: 0 },
      rejectRateLimitedCalls: true,
    });
  }

  async send(alert: Alert): Promise<void> {
    const result = await this.client.chat.postMessage({
      channel: this.channel,
      ...buildSlackAlert(alert),
      mrkdwn: false,
      parse: 'none',
      unfurl_links: false,
      unfurl_media: false,
    });
    if (!result.ok) throw new Error('Slack rejected message');
  }
}
