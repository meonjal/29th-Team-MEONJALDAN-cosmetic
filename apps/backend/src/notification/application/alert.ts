// 큐로 전달해도 같은 의미를 갖도록 JSON 값만 허용한다.
export interface Alert {
  level: 'ERROR' | 'WARN';
  source: string;
  summary: string;
  occurredAt: string;
  environment?: string;
  service?: string;
  traceId?: string;
  location?: string;
  frames?: { call?: string; location: string }[];
  cause?: string;
  server?: { hostname: string; version?: string };
  timing?: { thresholdMs: number; actualMs: number };
  http?: {
    method: string;
    route: string;
    status?: number;
    durationMs?: number;
  };
}

export abstract class AlertPublisher {
  abstract publish(alert: Alert): Promise<void>;
}

export abstract class AlertSender {
  abstract send(alert: Alert): Promise<void>;
}
