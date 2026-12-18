import { ErrorShipper, errorTarget, type ErrorReport } from './error-shipper';

const env = (SENTRY_DSN?: string) =>
  errorTarget({ SENTRY_DSN } as unknown as NodeJS.ProcessEnv);

async function send(...reports: ErrorReport[]) {
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => new Response(null, { status: 200 }));
  const shipper = new ErrorShipper(env('https://key@errors.test/7'));
  for (const report of reports) shipper.report(report);
  await shipper.onApplicationShutdown();
  return request.mock.calls.map(([url, init]) => {
    const lines = String(init?.body).split('\n');
    return { url, init, lines, event: JSON.parse(lines[2]) };
  });
}
afterEach(() => jest.restoreAllMocks());

function failure(line: number) {
  const error = new Error('private-message', {
    cause: Object.assign(new TypeError('private-cause'), { code: '23505' }),
  });
  error.stack = `Error: private-message
    at Catalog.load (/private/src/catalog.service.ts:${line}:9)
    at next (/app/node_modules/express/index.js:1:1)
    at Controller.get (/private/src/catalog.controller.ts:12:3)`;
  return error;
}

it('올바른 DSN이 있을 때만 전송을 켠다', () => {
  expect(env('https://key@errors.test/7')).toMatchObject({
    url: 'https://errors.test/api/7/envelope/',
    headers: { 'X-Sentry-Auth': expect.stringContaining('sentry_key=key') },
  });
  expect(env('http://key@127.0.0.1:4744/1')).toBeDefined();
  for (const invalid of [
    undefined,
    '',
    'https://errors.test/7',
    'https://key@errors.test/',
    'http://key@errors.test/7',
  ])
    expect(env(invalid)).toBeUndefined();
});

it('원문 없이 예외 종류, 코드와 위치를 Sentry 형식으로 한 건씩 보낸다', async () => {
  const sent = await send(
    {
      level: 'error',
      error: failure(31),
      source: 'HttpErrorFilter',
      traceId: 'id-1',
      transaction: 'GET /api/catalog',
    },
    { level: 'error', error: '참조 누락 user@example.com', source: 'Post' },
  );
  expect(sent).toHaveLength(2);
  expect(sent[0].lines).toHaveLength(3);
  expect(JSON.parse(sent[0].lines[0]).event_id).toBe(sent[0].event.event_id);
  expect(sent[0].event).toMatchObject({
    event_id: expect.stringMatching(/^[a-f0-9]{32}$/),
    level: 'error',
    transaction: 'GET /api/catalog',
    tags: { source: 'HttpErrorFilter', trace_id: 'id-1' },
    exception: {
      values: [
        { type: 'TypeError', value: '' },
        {
          type: 'Error',
          value: '23505',
          stacktrace: {
            frames: [
              { filename: 'catalog.controller.ts', lineno: 12 },
              {
                filename: 'catalog.service.ts',
                function: 'Catalog.load',
                lineno: 31,
                colno: 9,
              },
            ],
          },
        },
      ],
    },
  });
  expect(sent[1].event).toMatchObject({ message: '참조 누락 [redacted]' });
  expect(JSON.stringify(sent.map(({ event }) => event))).not.toMatch(
    /private|example\.com/,
  );
});

it('줄 번호만 다른 오류는 묶고 다른 원인은 나눈다', async () => {
  const other = failure(31);
  other.cause = undefined;
  const sent = await send(
    { level: 'error', error: failure(31) },
    { level: 'error', error: failure(40) },
    { level: 'error', error: other },
  );
  const [a, b, c] = sent.map(({ event }) => event.fingerprint.join('|'));
  expect(a).toBe(b);
  expect(a).not.toBe(c);
});
