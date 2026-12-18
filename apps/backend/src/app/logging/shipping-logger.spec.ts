import { BadRequestException, type LoggerService } from '@nestjs/common';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { ErrorReport, ErrorShipper } from './error-shipper';
import type { LogRow, LogShipper } from './log-shipper';
import { ShippingLogger } from './shipping-logger';

function setup() {
  const inner = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  } satisfies LoggerService;
  const sent: LogRow[] = [];
  const shipper = { push: (row: LogRow) => void sent.push(row) };
  const reports: ErrorReport[] = [];
  const errors = { report: (report: ErrorReport) => void reports.push(report) };
  return {
    inner,
    sent,
    reports,
    logger: new ShippingLogger(
      inner,
      shipper as unknown as LogShipper,
      errors as unknown as ErrorShipper,
    ),
  };
}

it('기존 로거에는 원문을 넘기고 저장소에는 민감 정보를 뺀 값을 보낸다', () => {
  const { inner, sent, logger } = setup();
  const failure = new Error('private-message', { cause: new TypeError('x') });
  failure.stack =
    'Error: private-message\n    at Catalog.load (/private/catalog.service.ts:31:9)';
  logger.log('가입 user@example.com', 'Auth');
  logger.warn({ message: '지연', thresholdMs: 500, actualMs: 820 }, 'Catalog');
  logger.warn({ password: 'private-value' }, 'Catalog');
  logger.error(failure, undefined, 'Catalog');
  logger.error('실패 token=private-token', 'stack\n  at x', 'Catalog');
  logger.debug('private-debug');
  logger.error(new Error('x'), 'token=private');
  expect(inner.error).toHaveBeenCalledWith(failure, undefined, 'Catalog');
  expect(inner.debug).toHaveBeenCalledTimes(1);
  expect(sent).toHaveLength(6);
  expect(sent[0]).toMatchObject({
    level: 'info',
    source: 'Auth',
    message: '가입 [redacted]',
  });
  expect(sent[1]).toMatchObject({ threshold_ms: 500, actual_ms: 820 });
  expect(sent[3]).toMatchObject({
    level: 'error',
    message: 'Error',
    error_cause: 'TypeError',
    error_frames: 'Catalog.load catalog.service.ts:31:9',
  });
  expect(sent[5].source).toBeUndefined();
  expect(JSON.stringify(sent)).not.toMatch(/private|example\.com/);
});

it('동시에 처리하는 요청의 로그를 각 요청 ID로 묶는다', async () => {
  const { sent, logger } = setup();
  await Promise.all(
    ['a', 'b'].map(async (id) => {
      const req = new IncomingMessage(new Socket());
      const res = new ServerResponse(req);
      res.setHeader('X-Request-Id', id);
      let work: Promise<void> | undefined;
      logger.trackRequest(req, res, () => {
        work = Promise.resolve().then(() => logger.log(`작업 ${id}`, 'Test'));
      });
      await work;
    }),
  );
  logger.log('요청 밖', 'Test');
  expect(sent.map((row) => [row.message, row.trace_id])).toEqual([
    ['작업 a', 'a'],
    ['작업 b', 'b'],
    ['요청 밖', undefined],
  ]);
});

it('요청 로그를 조회용 열로 바꾼다', () => {
  const { sent, logger } = setup();
  logger.warn(
    {
      '요청 ID': 'id-1',
      '요청 메서드': 'GET',
      '경로 패턴': '/api/posts/:id',
      '상태 코드': 404,
      '응답 완료': true,
      '소요 시간(ms)': 12,
    },
    'HTTP 요청',
  );
  expect(sent[0]).toMatchObject({
    level: 'warn',
    message: 'GET /api/posts/:id',
    trace_id: 'id-1',
    method: 'GET',
    route: '/api/posts/:id',
    status: 404,
    completed: true,
    duration_ms: 12,
  });
});

it('필터가 처리한 예외는 서버 오류만 기록한다', () => {
  const { sent, logger } = setup();
  logger.captureException(new BadRequestException());
  logger.captureException(Object.assign(new Error(), { statusCode: 413 }));
  logger.captureException(new TypeError('private'));
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ level: 'error', message: 'TypeError' });
});

it('전송 준비가 실패해도 호출한 코드에 예외를 던지지 않는다', () => {
  const inner = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const push = () => {
    throw new Error('full');
  };
  const logger = new ShippingLogger(
    inner,
    { push } as unknown as LogShipper,
    {} as ErrorShipper,
  );
  expect(() => logger.log('계속')).not.toThrow();
  expect(inner.log).toHaveBeenCalled();
});

it('요청 로그를 뺀 오류를 요청 경로와 함께 에러 저장소에 넘긴다', () => {
  const { reports, logger } = setup();
  const req = Object.assign(new IncomingMessage(new Socket()), {
    method: 'GET',
    route: { path: '/api/posts/:id' },
  });
  const res = new ServerResponse(req);
  res.setHeader('X-Request-Id', 'id-1');
  const failure = new TypeError('private');
  logger.trackRequest(req, res, () => {
    logger.captureException(new BadRequestException());
    logger.captureException(failure);
    logger.warn('경고', 'Test');
    logger.error({ '요청 ID': 'id-1', '상태 코드': 500 }, 'HTTP 요청');
  });
  expect(reports).toEqual([
    expect.objectContaining({
      level: 'error',
      error: failure,
      source: 'HttpErrorFilter',
      traceId: 'id-1',
      transaction: 'GET /api/posts/:id',
    }),
  ]);
});

it('전용 필터가 처리한 5xx는 응답이 끝날 때 한 번만 기록한다', () => {
  const { reports, logger } = setup();
  const respond = (status: number, capture: boolean) => {
    const req = Object.assign(new IncomingMessage(new Socket()), {
      method: 'POST',
      route: { path: '/api/products' },
    });
    const res = new ServerResponse(req);
    res.setHeader('X-Request-Id', `id-${status}`);
    logger.trackRequest(req, res, () => {
      if (capture) logger.captureException(new TypeError());
      res.statusCode = status;
    });
    res.emit('finish');
  };
  respond(503, false);
  respond(500, true);
  respond(404, false);
  expect(reports).toHaveLength(2);
  expect(reports[0]).toMatchObject({
    error: 'HTTP 503',
    traceId: 'id-503',
    transaction: 'POST /api/products',
  });
  expect(reports[1].error).toBeInstanceOf(TypeError);
});
