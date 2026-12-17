import { buildSlackAlert } from './slack-alert.template';

const base = {
  source: 'Catalog',
  environment: 'production',
  service: 'User API',
  summary: 'TypeError',
  occurredAt: '2026-12-16T15:01:02.000Z',
  traceId: 'abc-123',
};

it('에러의 코드 위치, 한국 시각, 응답과 로그 검색 키를 본문과 알림 미리보기에 표시한다', () => {
  const { blocks, text } = buildSlackAlert({
    ...base,
    level: 'ERROR',
    location: 'catalog.ts:23:9',
    http: { method: 'GET', route: '/products/:id', status: 500, durationMs: 0 },
  });
  expect(blocks.map((block) => block.type)).toEqual([
    'header',
    'section',
    'section',
    'context',
  ]);
  expect(blocks[0]).toMatchObject({
    text: { text: '🚨 [PROD] User API · ERROR' },
  });
  expect(JSON.stringify(blocks)).not.toMatch(/divider|fields|응답 시간/);
  for (const value of [
    '[PROD] User API · ERROR',
    'TypeError',
    '2026-12-17 00:01:02 KST',
    'GET',
    '/products/:id',
    '500 Internal Server Error',
    'catalog.ts:23:9',
    'abc-123',
  ]) {
    expect(JSON.stringify(blocks)).toContain(value);
    expect(text).toContain(value);
  }
});

it('백그라운드 경고에 요청 필드를 만들지 않고 Slack 멘션을 이스케이프한다', () => {
  const { blocks, text } = buildSlackAlert({
    ...base,
    level: 'WARN',
    summary: '<!channel> <@U123> & timeout',
  });
  expect(text).toContain('[PROD] User API · WARN');
  expect(text).toContain('&lt;!channel&gt; &lt;@U123&gt; &amp; timeout');
  expect(JSON.stringify(blocks)).not.toMatch(
    /<!channel>|<@U123>|Threshold|Request|undefined/,
  );
});

it('로그의 백틱과 멘션이 코드 블록을 벗어나지 않는다', () => {
  const { blocks } = buildSlackAlert({
    ...base,
    level: 'WARN',
    summary: 'timeout ``` <!here> & <@U123>',
    traceId: undefined,
  });
  expect(blocks).toHaveLength(4);
  expect(blocks[1]).toMatchObject({
    text: {
      type: 'mrkdwn',
      verbatim: true,
      text: '```timeout ˋˋˋ &lt;!here&gt; &amp; &lt;@U123&gt;```',
    },
  });
});
