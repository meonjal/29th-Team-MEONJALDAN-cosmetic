import { HttpException, type LoggerService } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  errorDetails,
  summarize,
  warningDetails,
} from '../../notification/infra-external/alert.logger';
import type { ErrorShipper } from './error-shipper';
import type { LogRow, LogShipper } from './log-shipper';

type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

interface TrackedRequest {
  id: string;
  req: IncomingMessage & { route?: { path?: unknown } };
  captured?: boolean;
}

/** 기존 로거의 출력은 그대로 두고, 민감 정보를 뺀 사본을 로그·에러 저장소로 보낸다. */
export class ShippingLogger implements LoggerService {
  private readonly requests = new AsyncLocalStorage<TrackedRequest>();

  constructor(
    private readonly inner: LoggerService,
    private readonly shipper: LogShipper,
    private readonly errors: ErrorShipper,
  ) {}

  log(message: unknown, ...params: unknown[]) {
    this.inner.log(message, ...params);
    this.ship('info', message, params);
  }

  warn(message: unknown, ...params: unknown[]) {
    this.inner.warn(message, ...params);
    this.ship('warn', message, params);
  }

  error(message: unknown, ...params: unknown[]) {
    this.inner.error(message, ...params);
    this.ship('error', message, params);
  }

  fatal(message: unknown, ...params: unknown[]) {
    this.inner.fatal?.(message, ...params);
    this.ship('fatal', message, params);
  }

  // 양이 많은 debug와 verbose는 로컬에만 남긴다.
  debug(message: unknown, ...params: unknown[]) {
    this.inner.debug?.(message, ...params);
  }

  verbose(message: unknown, ...params: unknown[]) {
    this.inner.verbose?.(message, ...params);
  }

  /** requestLog 다음에 등록한다. 같은 요청의 로그를 X-Request-Id로 묶는다. */
  readonly trackRequest = (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const id = res.getHeader('X-Request-Id');
    if (typeof id !== 'string') return next();
    const request: TrackedRequest = { id, req };
    // 컨트롤러 전용 필터가 처리한 5xx는 captureException을 거치지 않는다.
    res.once('finish', () => {
      if (res.statusCode < 500 || request.captured) return;
      this.errors.report({
        level: 'error',
        error: `HTTP ${res.statusCode}`,
        source: 'HTTP',
        traceId: id,
        transaction: transaction(request),
      });
    });
    this.requests.run(request, next);
  };

  /** 응답으로 바뀌어 로그에 남지 않는 예외를 기록한다. 4xx는 요청 로그로 충분하다. */
  readonly captureException = (error: unknown) => {
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : error instanceof Error && 'statusCode' in error
          ? error.statusCode
          : undefined;
    if (typeof status === 'number' && status < 500) return;
    const request = this.requests.getStore();
    if (request) request.captured = true;
    this.ship('error', error, ['HttpErrorFilter']);
  };

  private ship(level: Level, message: unknown, params: unknown[]) {
    try {
      const context = params.at(-1);
      const source =
        typeof context === 'string' && /^[\p{L}\p{N}_. -]{1,80}$/u.test(context)
          ? summarize(context)
          : undefined;
      const request = this.requests.getStore();
      const http = requestRow(message);
      this.shipper.push({
        occurred_at: new Date().toISOString(),
        level,
        service: process.env.SERVICE_NAME?.trim() || 'backend',
        environment: process.env.NODE_ENV || 'unknown',
        revision: process.env.BUILD_REVISION || undefined,
        source,
        trace_id: request?.id,
        ...(http ?? describe(level, message, params[0])),
      });
      // 요청 로그의 5xx는 원인 예외가 따로 기록되므로 제외한다.
      if ((level === 'error' || level === 'fatal') && !http) {
        this.errors.report({
          level,
          error: message,
          stack: params[0],
          source,
          traceId: request?.id,
          transaction: request && transaction(request),
        });
      }
    } catch {
      // 전송 준비가 실패해도 요청 처리는 계속한다.
    }
  }
}

/** 실제 URL 대신 경로 패턴을 사용한다. */
function transaction({ req }: TrackedRequest) {
  const path = req.route?.path;
  return typeof path === 'string' ? `${req.method} ${path}` : undefined;
}

/** SQL로 바로 조회할 수 있게 requestLog의 항목을 고정된 열로 바꾼다. */
function requestRow(message: unknown): LogRow | undefined {
  if (!message || typeof message !== 'object' || !('요청 ID' in message))
    return undefined;
  const entry = message as Record<string, unknown>;
  const method = String(entry['요청 메서드']);
  const route = String(entry['경로 패턴'] ?? '(unknown route)');
  return {
    message: `${method} ${route}`,
    trace_id: String(entry['요청 ID']),
    method,
    route,
    status: Number(entry['상태 코드']),
    completed: entry['응답 완료'] === true,
    duration_ms: Number(entry['소요 시간(ms)']),
  };
}

function describe(level: Level, message: unknown, stack: unknown): LogRow {
  if (message instanceof Error || level === 'error' || level === 'fatal') {
    const { summary, cause, frames } = errorDetails(message, stack);
    return {
      message: summary,
      error_cause: cause,
      error_frames:
        frames
          .map(({ call, location }) => (call ? `${call} ` : '') + location)
          .join('\n') || undefined,
    };
  }
  const details = warningDetails(message);
  return {
    message: details.summary,
    threshold_ms: details.timing?.thresholdMs,
    actual_ms: details.timing?.actualMs,
  };
}
