import { randomUUID } from 'node:crypto';
import {
  errorDetails,
  summarize,
} from '../../notification/infra-external/alert.logger';
import { ApiHttpException } from '../http/error-response';
import { BatchShipper, secureUrl, type ShipTarget } from './batch-shipper';

export interface ErrorReport {
  level: 'error' | 'fatal';
  error: unknown;
  stack?: unknown;
  source?: string;
  traceId?: string;
  transaction?: string;
}
type ErrorEvent = { event_id: string } & Record<string, unknown>;

/** Sentry DSN(https://<키>@<주소>/<프로젝트 번호>)을 수신 주소로 바꾼다. */
export function errorTarget(env: NodeJS.ProcessEnv): ShipTarget | undefined {
  const dsn = secureUrl(env.SENTRY_DSN?.trim());
  const project = dsn?.pathname.match(/^\/(\d+)$/)?.[1];
  if (!dsn?.username || !project) return undefined;
  return {
    url: `${dsn.origin}/api/${project}/envelope/`,
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=cosmetic-backend/1.0, sentry_key=${dsn.username}`,
    },
  };
}

/** 서버 오류를 Sentry 형식으로 Rustrak에 보낸다. 형식상 한 번에 한 건씩 보낸다. */
export class ErrorShipper extends BatchShipper<ErrorEvent> {
  constructor(target?: ShipTarget) {
    super(target, 1, 100);
  }

  report(report: ErrorReport) {
    if (this.enabled) this.push(errorEvent(report));
  }

  protected encode([event]: ErrorEvent[]) {
    return [
      { event_id: event.event_id, sent_at: new Date().toISOString() },
      { type: 'event' },
      event,
    ]
      .map((line) => JSON.stringify(line))
      .join('\n');
  }
}

function errorEvent(report: ErrorReport): ErrorEvent {
  const { level, error, stack, source, traceId, transaction } = report;
  const { summary, cause, frames } = errorDetails(error, stack);
  const code = errorCode(error);
  // 배포마다 바뀌는 줄 번호를 빼서 같은 오류가 한 이슈로 묶이게 한다.
  const origin = frames[0]
    ? `${frames[0].call ?? ''}@${frames[0].location.replace(/:\d+:\d+$/, '')}`
    : (transaction ?? source ?? '');
  // Sentry는 바깥쪽 호출과 원인 예외를 앞에 둔다.
  const stacktrace = frames.length
    ? { frames: frames.map(stackFrame).reverse() }
    : undefined;
  return {
    event_id: randomUUID().replaceAll('-', ''),
    timestamp: Date.now() / 1000,
    platform: 'node',
    level,
    environment: process.env.NODE_ENV || 'unknown',
    release: process.env.BUILD_REVISION || undefined,
    transaction,
    tags: {
      service: process.env.SERVICE_NAME?.trim() || 'backend',
      source,
      trace_id: traceId,
    },
    fingerprint: [
      error instanceof Error ? summary : template(summary),
      code ?? '',
      cause ?? '',
      origin,
    ],
    ...(error instanceof Error
      ? {
          exception: {
            values: [
              ...(cause ? [{ type: cause, value: '' }] : []),
              { type: summary, value: code ?? '', stacktrace },
            ],
          },
        }
      : { message: summary }),
  };
}

/** 문자열 오류에 섞인 식별자와 건수를 빼서 대상 데이터가 달라도 한 이슈로 묶는다. */
function template(message: string) {
  if (/^HTTP \d{3}$/.test(message)) return message;
  return message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/gi, '<id>')
    .replace(/\d+/g, '<n>');
}

function stackFrame({ call, location }: { call?: string; location: string }) {
  const [, filename, line, column] = location.match(/^(.+):(\d+):(\d+)$/) ?? [];
  return {
    filename,
    function: call,
    lineno: Number(line),
    colno: Number(column),
    in_app: true,
  };
}

/** 예외 메시지는 보내지 않으므로 23505, ECONNREFUSED 같은 코드로 원인을 구분한다. */
function errorCode(error: unknown): string | undefined {
  if (error instanceof ApiHttpException) return summarize(error.detail.code);
  for (const value of [error, error instanceof Error && error.cause]) {
    if (!(value instanceof Error) || !('code' in value)) continue;
    const { code } = value;
    if (typeof code === 'string' && /^[A-Z0-9_]{2,60}$/.test(code))
      return summarize(code);
  }
  return undefined;
}
