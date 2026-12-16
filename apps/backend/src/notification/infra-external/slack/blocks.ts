import type { KnownBlock, MrkdwnElement } from '@slack/types';
import type { Alert } from '../../application/alert';

const koreanTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'short',
  timeStyle: 'medium',
});

function escapeSlack(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function code(value: string, fence = '`') {
  return fence + escapeSlack(value.replaceAll('`', 'ˋ')) + fence;
}

function markdown(text: string): MrkdwnElement {
  return { type: 'mrkdwn', text, verbatim: true };
}

export type Bullet = [label: string, value: string];

export function requestOrContext({ http, source }: Alert): Bullet {
  return http
    ? ['Request', `${http.method} ${http.route}`]
    : ['Context', source];
}

export function buildMessage(alert: Alert, summary: string, details: Bullet[]) {
  const { level, traceId, occurredAt, environment } = alert;
  const env =
    environment === 'production'
      ? 'PROD'
      : (environment || 'unknown').toUpperCase();
  const title = `[${env}] ${alert.service || 'Cosmetic Backend'} · ${level}`;
  const time = `${koreanTime.format(new Date(occurredAt))} KST`;
  const bullets = [...details];
  if (traceId) bullets.push(['Trace ID', traceId]);

  const blocks: KnownBlock[] = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        emoji: false,
        text: `${level === 'ERROR' ? '🚨' : '⚠️'} ${title}`.slice(0, 150),
      },
    },
    { type: 'section', text: markdown(code(summary, '```')) },
    {
      type: 'section',
      text: markdown(
        bullets.map(([key, value]) => `• *${key}*  ${code(value)}`).join('\n'),
      ),
    },
    { type: 'context', elements: [markdown(`🕐 ${time}`)] },
  ];
  // 알림 미리보기와 스크린 리더에도 본문과 같은 정보만 제공한다.
  const text = escapeSlack(
    [
      title,
      summary,
      ...bullets.map(([key, value]) => `${key} ${value}`),
      time,
    ].join('\n'),
  );
  return { blocks, text };
}
