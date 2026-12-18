import { ConsoleLogger } from '@nestjs/common';
import { LogShipper, logTarget } from './log-shipper';

const url = 'https://logs.test/ingest';
const auth = 'writer:secret';
const config = logTarget({
  LOG_INGEST_URL: url,
  LOG_INGEST_AUTH: auth,
} as unknown as NodeJS.ProcessEnv);
const reply = (status: number) => new Response(null, { status });
let request: jest.SpiedFunction<typeof fetch>;
let warn: jest.SpyInstance;
const rows = (call: number) =>
  JSON.parse(String(request.mock.calls[call][1]?.body)) as { n: number }[];

beforeEach(() => {
  jest.useFakeTimers();
  request = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => reply(200));
  warn = jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  jest.spyOn(ConsoleLogger.prototype, 'log').mockImplementation();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('두 값이 있고 HTTPS 또는 로컬 주소일 때만 전송을 켠다', () => {
  const env = (LOG_INGEST_URL?: string, LOG_INGEST_AUTH?: string) =>
    logTarget({ LOG_INGEST_URL, LOG_INGEST_AUTH } as NodeJS.ProcessEnv);
  expect(env(url, auth)).toMatchObject({ url });
  expect(env('http://127.0.0.1:4740/x', 'a:b')).toBeDefined();
  expect(env('http://logs.test/x', 'a:b')).toBeUndefined();
  expect(env('logs.test', 'a:b')).toBeUndefined();
  expect(env(url)).toBeUndefined();
  expect(env(undefined, 'a:b')).toBeUndefined();
});

it('설정이 없으면 전송하지 않는다', async () => {
  const shipper = new LogShipper();
  shipper.push({ n: 1 });
  await jest.advanceTimersByTimeAsync(10_000);
  expect(shipper.enabled).toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it('로그를 모아 2초 뒤 한 번에 보낸다', async () => {
  const shipper = new LogShipper(config);
  shipper.push({ n: 1 });
  shipper.push({ n: 2 });
  await jest.advanceTimersByTimeAsync(1_999);
  expect(request).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(request).toHaveBeenCalledTimes(1);
  expect(rows(0)).toEqual([{ n: 1 }, { n: 2 }]);
  expect(request.mock.calls[0][1]).toMatchObject({
    redirect: 'error',
    headers: {
      Authorization: 'Basic ' + Buffer.from(auth).toString('base64'),
      'X-P-Stream': 'cosmetic-backend',
    },
  });
});

it('실패한 로그는 간격을 늘려 순서대로 다시 보내고 경고는 한 번만 남긴다', async () => {
  request
    .mockRejectedValueOnce(new TypeError('secret'))
    .mockResolvedValueOnce(reply(503));
  const shipper = new LogShipper(config);
  shipper.push({ n: 1 });
  await jest.advanceTimersByTimeAsync(2_000);
  shipper.push({ n: 2 });
  await jest.advanceTimersByTimeAsync(3_999);
  expect(request).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  expect(request).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(8_000);
  expect(request).toHaveBeenCalledTimes(3);
  expect(rows(2)).toEqual([{ n: 1 }, { n: 2 }]);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(warn.mock.calls)).not.toContain('secret');
});

it('장애 중에는 최근 5,000건만 보관하고 요청을 늘리지 않는다', async () => {
  request.mockRejectedValue(new TypeError('offline'));
  const shipper = new LogShipper(config);
  shipper.push({ n: -1 });
  await jest.advanceTimersByTimeAsync(2_000);
  for (let n = 0; n < 6_000; n++) shipper.push({ n });
  expect(request).toHaveBeenCalledTimes(1);
  request.mockClear();
  request.mockImplementation(async () => reply(200));
  await jest.advanceTimersByTimeAsync(60_000);
  const sent = request.mock.calls.flatMap((_, call) => rows(call));
  expect(sent).toHaveLength(5_000);
  expect(sent[0]).toEqual({ n: 1_000 });
  expect(sent.at(-1)).toEqual({ n: 5_999 });
});

it('거절된 묶음은 버리고 다음 로그를 보낸다', async () => {
  request.mockResolvedValueOnce(reply(400));
  const shipper = new LogShipper(config);
  shipper.push({ n: 1 });
  await jest.advanceTimersByTimeAsync(2_000);
  shipper.push({ n: 2 });
  await jest.advanceTimersByTimeAsync(2_000);
  expect(rows(1)).toEqual([{ n: 2 }]);
});

it('종료할 때 남은 로그를 보내고, 저장소가 멈춰 있으면 한 번만 시도한다', async () => {
  const shipper = new LogShipper(config);
  for (let n = 0; n < 3; n++) shipper.push({ n });
  await shipper.onApplicationShutdown();
  expect(rows(0)).toHaveLength(3);
  shipper.push({ n: 4 });

  request.mockClear();
  request.mockRejectedValue(new TypeError('offline'));
  const offline = new LogShipper(config);
  offline.push({ n: 1 });
  await offline.onApplicationShutdown();
  await jest.advanceTimersByTimeAsync(120_000);
  expect(request).toHaveBeenCalledTimes(1);
});

it('묶음이 차면 호출이 끝난 뒤 바로 보내고, 밀린 묶음도 이어서 보낸다', async () => {
  const shipper = new LogShipper(config);
  for (let n = 0; n < 1_500; n++) shipper.push({ n });
  expect(request).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(10);
  expect(request).toHaveBeenCalledTimes(3);
  expect(rows(2).at(-1)).toEqual({ n: 1_499 });
});

it('종료 제한 시간 3초가 이미 보내던 요청에도 적용된다', async () => {
  request.mockImplementation(
    (_url, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new Error('aborted')),
        );
      }),
  );
  const shipper = new LogShipper(config);
  shipper.push({ n: 1 });
  await jest.advanceTimersByTimeAsync(2_000);
  const done = jest.fn();
  void shipper.onApplicationShutdown().then(done);
  await jest.advanceTimersByTimeAsync(2_999);
  expect(done).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});
