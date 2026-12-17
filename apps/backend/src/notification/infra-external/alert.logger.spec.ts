import { ConsoleLogger } from '@nestjs/common';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { AlertLogger } from './alert.logger';

afterEach(() => {
  jest.restoreAllMocks();
});

it('경고와 에러를 발행하고 토큰, 스택, 객체를 전송하지 않는다', () => {
  jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  jest.spyOn(ConsoleLogger.prototype, 'error').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const logger = new AlertLogger({ publish });
  logger.warn('timeout token=private', 'Catalog');
  logger.error(new Error('private'), 'private stack', 'Catalog');
  logger.error({ secret: 'private' });
  expect(publish).toHaveBeenCalledWith(
    expect.objectContaining({
      level: 'WARN',
      source: 'Catalog',
      summary: 'timeout [redacted]',
    }),
  );
  expect(publish).toHaveBeenCalledWith(
    expect.objectContaining({ level: 'ERROR', summary: 'Error' }),
  );
  expect(JSON.stringify(publish.mock.calls)).not.toContain('private');
});

it('기본 예외 로그와 HTTP 500은 한 번만 발행하며 4xx와 요청 원문은 제외한다', () => {
  jest.spyOn(ConsoleLogger.prototype, 'error').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const logger = new AlertLogger({ publish });
  const failure = new TypeError('private');
  failure.stack =
    'TypeError: private\n    at getItem (/private/src/catalog.service.ts:31:9)';
  for (const status of [404, 500]) {
    const req = Object.assign(new IncomingMessage(new Socket()), {
      method: 'GET',
      url: '/items/1?secret=value',
      route: { path: '/items/:id' },
    });
    const res = new ServerResponse(req);
    res.statusCode = status;
    const next = jest.fn(() => {
      if (status === 500) logger.error(failure, undefined, 'ExceptionsHandler');
    });
    logger.observeHttp(req, res, next);
    expect(next).toHaveBeenCalled();
    res.emit('finish');
    if (status === 500) {
      const traceId = res.getHeader('X-Request-Id');
      expect(traceId).toEqual(expect.any(String));
      expect(publish.mock.calls[0][0].traceId).toBe(traceId);
      expect(ConsoleLogger.prototype.error).toHaveBeenCalledWith(
        failure,
        undefined,
        'ExceptionsHandler traceId=' + traceId,
      );
    }
  }
  expect(publish).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(publish.mock.calls)).not.toMatch(
    /private|secret|items\/1/,
  );
  expect(publish).toHaveBeenCalledWith(
    expect.objectContaining({
      summary: 'TypeError',
      location: 'catalog.service.ts:31:9',
      http: {
        status: 500,
        method: 'GET',
        route: '/items/:id',
        durationMs: expect.any(Number),
      },
    }),
  );
});

it('발행이 실패하면 로컬 로그만 남기고 재발행하지 않는다', async () => {
  jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  const diagnostic = jest
    .spyOn(ConsoleLogger.prototype, 'error')
    .mockImplementation();
  const publish = jest.fn().mockRejectedValue(new Error('unavailable'));
  new AlertLogger({ publish }).warn('slow', 'Catalog');
  await Promise.resolve();
  expect(diagnostic).toHaveBeenCalledWith('알림 발행 실패');
  expect(publish).toHaveBeenCalledTimes(1);
});

it('동시에 처리하는 요청의 비동기 경고와 5xx를 각각 같은 ID로 묶는다', async () => {
  jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  jest.spyOn(ConsoleLogger.prototype, 'error').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const logger = new AlertLogger({ publish });
  await Promise.all(
    ['/a', '/b'].map(async (path) => {
      const req = Object.assign(new IncomingMessage(new Socket()), {
        method: 'POST',
        route: { path },
      });
      const res = new ServerResponse(req);
      let work: Promise<void> | undefined;
      logger.observeHttp(req, res, () => {
        work = Promise.resolve().then(() => logger.warn('slow', 'Catalog'));
      });
      await work;
      res.statusCode = 503;
      res.emit('finish');
      const alerts = publish.mock.calls
        .map(([event]) => event)
        .filter((event) => event.http.route === path);
      expect(alerts.map((event) => event.level)).toEqual(['WARN', 'ERROR']);
      expect(
        alerts.every(
          (event) => event.traceId === res.getHeader('X-Request-Id'),
        ),
      ).toBe(true);
      expect(alerts[0].http.status).toBeUndefined();
      expect(alerts[1].http.status).toBe(503);
    }),
  );
  expect(new Set(publish.mock.calls.map(([event]) => event.traceId)).size).toBe(
    2,
  );
});

it('원인 예외의 종류와 앱 호출 경로만 최대 세 개까지 남긴다', () => {
  jest.spyOn(ConsoleLogger.prototype, 'error').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const failure = new Error('private', { cause: new TypeError('private') });
  failure.stack = [
    'Error: private',
    '    at dependency (/private/node_modules/sdk/index.js:1:1)',
    ...Array.from(
      { length: 4 },
      (_, i) =>
        `    at async Catalog.load${i} (/private/catalog.service.ts:${i + 1}:9)`,
    ),
  ].join('\n');
  new AlertLogger({ publish }).error(failure, 'Catalog');
  const event = publish.mock.calls[0][0];
  expect(event.frames).toHaveLength(3);
  expect(event.frames[0]).toEqual({
    call: 'Catalog.load0',
    location: 'catalog.service.ts:1:9',
  });
  expect(event.cause).toBe('TypeError');
  expect(event.server.hostname).toBeTruthy();
  expect(JSON.stringify(event)).not.toMatch(/private|node_modules|load3/);
});

it('구조화된 경고에서 시간 지표와 마스킹한 메시지만 전달한다', () => {
  jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const logger = new AlertLogger({ publish });
  logger.warn(
    {
      message: 'slow token=private',
      thresholdMs: 0,
      actualMs: 820,
      other: 'private',
    },
    'Catalog',
  );
  logger.warn(
    { message: 'private', thresholdMs: 500, actualMs: NaN },
    'Catalog',
  );
  expect(publish.mock.calls[0][0]).toMatchObject({
    summary: 'slow [redacted]',
    timing: { thresholdMs: 0, actualMs: 820 },
  });
  expect(publish.mock.calls[1][0].timing).toBeUndefined();
  expect(JSON.stringify(publish.mock.calls)).not.toContain('private');
});

it('요청 로그를 재전송하지 않고 필터가 포착한 예외와 기존 요청 ID를 사용한다', () => {
  jest.spyOn(ConsoleLogger.prototype, 'warn').mockImplementation();
  jest.spyOn(ConsoleLogger.prototype, 'error').mockImplementation();
  const publish = jest.fn().mockResolvedValue(undefined);
  const logger = new AlertLogger({ publish });
  const req = new IncomingMessage(new Socket());
  const res = new ServerResponse(req);
  res.setHeader('X-Request-Id', 'existing-id');
  res.statusCode = 500;
  logger.warn({}, 'HTTP 요청');
  logger.observeHttp(req, res, () =>
    logger.captureException(new TypeError('private')),
  );
  res.emit('finish');
  logger.error({}, 'HTTP 요청');
  expect(publish).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[0][0]).toMatchObject({
    traceId: 'existing-id',
    summary: 'TypeError',
  });
});
