import { errorTemplate } from './error.template';

it('에러 불릿 목록과 미리보기에서 서버, 호출 경로, 응답 시간을 제외한다', () => {
  const { blocks, text } = errorTemplate({
    level: 'ERROR',
    source: 'HTTP',
    summary: '상품 조회 실패',
    traceId: 'test-id',
    occurredAt: '2026-12-16T12:00:00Z',
    http: { method: 'GET', route: '/items/:id', status: 500, durationMs: 1284 },
    cause: 'TypeError',
    location: 'item.ts:1:2',
    frames: [
      { call: 'Item.get', location: 'item.ts:1:2' },
      { call: 'Controller.get', location: 'controller.ts:3:4' },
    ],
    server: { hostname: 'api-1', version: 'abc123' },
  });
  expect(blocks[1]).toMatchObject({
    text: { text: '```TypeError: 상품 조회 실패```' },
  });
  expect(blocks[2]).toMatchObject({
    text: {
      text: [
        '• *Request*  `GET /items/:id`',
        '• *Status*  `500 Internal Server Error`',
        '• *Location*  `item.ts:1:2`',
        '• *Trace ID*  `test-id`',
      ].join('\n'),
    },
  });
  expect(JSON.stringify({ blocks, text })).not.toMatch(
    /Item.get|Controller.get|api-1|abc123|1284|undefined/,
  );
});

it('백그라운드 작업의 에러에는 요청 대신 발생 위치를 표시한다', () => {
  const { blocks } = errorTemplate({
    level: 'ERROR',
    source: 'ProductSync',
    summary: 'timeout',
    occurredAt: '2026-12-16T12:00:00Z',
  });
  expect(blocks[2]).toMatchObject({
    text: { text: '• *Context*  `ProductSync`' },
  });
});
