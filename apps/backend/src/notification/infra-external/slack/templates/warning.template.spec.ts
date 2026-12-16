import { warningTemplate } from './warning.template';

it('지연 경고는 요청과 기준값 대비 측정값만 불릿으로 표시한다', () => {
  const { blocks, text } = warningTemplate({
    level: 'WARN',
    source: 'Catalog',
    summary: 'slow query',
    occurredAt: '2026-12-16T12:00:00Z',
    timing: { thresholdMs: 500, actualMs: 820 },
    http: { method: 'GET', route: '/items', status: 500 },
    server: { hostname: 'hidden' },
    location: 'hidden.ts:1:2',
  });
  expect(blocks[2]).toMatchObject({
    text: {
      text: '• *Request*  `GET /items`\n• *Threshold*  `500 ms → 820 ms`',
    },
  });
  expect(text).toContain('Threshold 500 ms → 820 ms');
  expect(JSON.stringify({ blocks, text })).not.toMatch(
    /hidden|Status|Location|Trace ID/,
  );
});
