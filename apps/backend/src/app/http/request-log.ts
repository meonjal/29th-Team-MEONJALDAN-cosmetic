import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { performance } from 'node:perf_hooks';

const logger = new Logger('HTTP 요청');

export function requestLog(
  req: IncomingMessage & { route?: { path?: string } },
  res: ServerResponse,
  next: () => void,
) {
  const requestId = randomUUID();
  res.setHeader('X-Request-Id', requestId);
  const start = performance.now();
  res.once('close', () => {
    const entry = {
      '요청 ID': requestId,
      '요청 메서드': req.method,
      '경로 패턴': req.route?.path ?? null,
      '상태 코드': res.statusCode,
      '응답 완료': res.writableFinished,
      '소요 시간(ms)': Math.round(performance.now() - start),
    };
    if (res.statusCode >= 500) logger.error(entry);
    else if (!res.writableFinished || res.statusCode >= 400) logger.warn(entry);
    else logger.log(entry);
  });
  next();
}
