import { STATUS_CODES } from 'node:http';
import type { Alert } from '../../../application/alert';
import { buildMessage, requestOrContext, type Bullet } from '../blocks';

export function errorTemplate(alert: Alert) {
  const { http, location, cause } = alert;
  const bullets: Bullet[] = [requestOrContext(alert)];
  if (http?.status)
    bullets.push([
      'Status',
      `${http.status} ${STATUS_CODES[http.status] ?? ''}`.trim(),
    ]);
  if (location) bullets.push(['Location', location]);
  const summary = alert.summary.trim() || '서버 로그 확인 필요';
  return buildMessage(
    alert,
    cause && cause !== summary ? `${cause}: ${summary}` : summary,
    bullets,
  );
}
