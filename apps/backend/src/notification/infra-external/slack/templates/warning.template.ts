import type { Alert } from '../../../application/alert';
import { buildMessage, requestOrContext, type Bullet } from '../blocks';

export function warningTemplate(alert: Alert) {
  const bullets: Bullet[] = [requestOrContext(alert)];
  if (alert.timing) {
    const { thresholdMs, actualMs } = alert.timing;
    bullets.push(['Threshold', `${thresholdMs} ms → ${actualMs} ms`]);
  }
  return buildMessage(
    alert,
    alert.summary.trim() || '서버 로그 확인 필요',
    bullets,
  );
}
