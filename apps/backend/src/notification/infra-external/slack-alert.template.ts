import type { Alert } from '../application/alert';
import { errorTemplate } from './slack/templates/error.template';
import { warningTemplate } from './slack/templates/warning.template';

export function buildSlackAlert(alert: Alert) {
  return alert.level === 'ERROR'
    ? errorTemplate(alert)
    : warningTemplate(alert);
}
