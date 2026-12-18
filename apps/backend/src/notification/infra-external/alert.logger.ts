import { ConsoleLogger, Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AlertPublisher, type Alert } from '../application/alert';

export function summarize(message: unknown): string {
  if (message instanceof Error) {
    return typeof message.name === 'string' &&
      /^[A-Za-z]{1,60}Error$/.test(message.name)
      ? message.name
      : 'Error';
  }
  if (typeof message !== 'string') return '구조화 로그 확인 필요';
  return message
    .slice(0, 1024)
    .split(/[\r\n]/, 1)[0]
    .replace(/https?:\/\/\S+|\S+@\S+|xox\w-\S+|\beyJ[\w.-]+/gi, '[redacted]')
    .replace(
      /\b(authorization|bearer|cookie|\w*(?:token|password|secret|api[_-]?key))\b.*/i,
      '[redacted]',
    )
    .slice(0, 300);
}

type RequestState = {
  traceId: string;
  request: IncomingMessage & { route?: { path?: string } };
  exception?: ReturnType<typeof errorDetails>;
};

// 예외 원문, 절대 경로, 외부 라이브러리 프레임은 이벤트에 포함하지 않는다.
export function errorDetails(message: unknown, stack: unknown) {
  const value = message instanceof Error ? message.stack : stack;
  const frames: NonNullable<Alert['frames']> = [];
  if (typeof value === 'string') {
    for (const line of value.slice(0, 8192).split('\n')) {
      if (!/^\s+at /.test(line) || line.includes('node_modules')) continue;
      const location = line.match(
        /[/\\]([\w.-]{1,100}\.[cm]?[jt]s:\d+:\d+)\)?$/,
      )?.[1];
      if (!location) continue;
      const call = line.match(/^\s+at (?:async )?([\w$.]{1,100}) \(/)?.[1];
      frames.push({ call, location });
      if (frames.length === 3) break;
    }
  }
  const cause =
    message instanceof Error && message.cause instanceof Error
      ? summarize(message.cause)
      : undefined;
  return {
    summary: summarize(message),
    cause,
    location: frames[0]?.location,
    frames,
  };
}

export function warningDetails(message: unknown) {
  if (
    message &&
    typeof message === 'object' &&
    'message' in message &&
    'thresholdMs' in message &&
    'actualMs' in message
  ) {
    const { thresholdMs, actualMs } = message;
    if (
      typeof message.message === 'string' &&
      typeof thresholdMs === 'number' &&
      typeof actualMs === 'number' &&
      Number.isFinite(thresholdMs) &&
      Number.isFinite(actualMs) &&
      thresholdMs >= 0 &&
      actualMs >= 0
    ) {
      return {
        summary: summarize(message.message),
        timing: { thresholdMs, actualMs },
      };
    }
  }
  return { summary: summarize(message) };
}

@Injectable()
export class AlertLogger extends ConsoleLogger {
  private readonly requests = new AsyncLocalStorage<RequestState>();

  constructor(private readonly publisher: AlertPublisher) {
    super();
  }

  override warn(message: unknown, ...params: unknown[]) {
    this.record('WARN', message, params);
  }

  override error(message: unknown, ...params: unknown[]) {
    this.record('ERROR', message, params);
  }

  private record(level: Alert['level'], message: unknown, params: unknown[]) {
    // requestLog는 모든 4xx·5xx를 기록한다. Slack은 응답 완료 시 5xx만 한 번 발행한다.
    if (params.at(-1) === 'HTTP 요청') {
      if (level === 'WARN') super.warn(message, ...params);
      else super.error(message, ...params);
      return;
    }
    const state = this.requests.getStore();
    const traceId = state?.traceId ?? randomUUID();
    const context = params.at(-1);
    const hasContext =
      typeof context === 'string' && /^[\w.-]{1,80}$/.test(context);
    const source = hasContext ? summarize(context) : 'backend';
    const tagged = `${source} traceId=${traceId}`;
    const args = hasContext ? params.slice(0, -1) : params;
    if (level === 'WARN') super.warn(message, ...args, tagged);
    else super.error(message, ...args, tagged);

    if (level === 'WARN') {
      this.report(
        { level, source, traceId, ...warningDetails(message) },
        state,
      );
      return;
    }
    const details = errorDetails(message, params[0]);
    // Nest의 예외 로그와 응답 정보를 한 건으로 합친다.
    if (state && context === 'ExceptionsHandler') {
      state.exception = details;
      return;
    }
    this.report({ level, source, traceId, ...details }, state);
  }

  readonly captureException = (error: unknown) => {
    const state = this.requests.getStore();
    if (state) state.exception = errorDetails(error, undefined);
  };

  readonly observeHttp = (
    req: RequestState['request'],
    res: ServerResponse,
    next: () => void,
  ) => {
    const requestId = res.getHeader('X-Request-Id');
    const traceId = typeof requestId === 'string' ? requestId : randomUUID();
    const state: RequestState = { traceId, request: req };
    const started = performance.now();
    if (!requestId) res.setHeader('X-Request-Id', traceId);
    res.once('finish', () => {
      if (res.statusCode < 500) return;
      const status = res.statusCode;
      const durationMs = Math.round(performance.now() - started);
      if (!state.exception)
        super.error(`HTTP ${status}`, `HTTP traceId=${state.traceId}`);
      this.report(
        {
          level: 'ERROR',
          source: 'HTTP',
          traceId: state.traceId,
          ...state.exception,
          summary: state.exception?.summary ?? `HTTP ${status}`,
        },
        state,
        { status, durationMs },
      );
    });
    this.requests.run(state, next);
  };

  private report(
    alert: Omit<Alert, 'occurredAt'>,
    state?: RequestState,
    response?: Pick<NonNullable<Alert['http']>, 'status' | 'durationMs'>,
  ) {
    const path = state?.request.route?.path;
    void this.publisher
      .publish({
        ...alert,
        service: process.env.SERVICE_NAME?.trim().slice(0, 64) || undefined,
        environment: process.env.NODE_ENV?.slice(0, 25) || 'unknown',
        occurredAt: new Date().toISOString(),
        server:
          alert.level === 'ERROR'
            ? {
                hostname: hostname().slice(0, 100),
                version:
                  process.env.APP_VERSION?.trim().slice(0, 64) || undefined,
              }
            : undefined,
        http: state
          ? {
              method: state.request.method ?? 'HTTP',
              route:
                typeof path === 'string'
                  ? path.slice(0, 256)
                  : '(unknown route)',
              ...response,
            }
          : undefined,
      })
      .catch(() => super.error('알림 발행 실패'));
  }
}
