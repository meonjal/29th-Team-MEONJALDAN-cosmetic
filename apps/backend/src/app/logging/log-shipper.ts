import { BatchShipper, secureUrl, type ShipTarget } from './batch-shipper';

export type LogRow = Record<string, string | number | boolean | undefined>;

/** 두 값이 모두 있을 때만 켠다. */
export function logTarget(env: NodeJS.ProcessEnv): ShipTarget | undefined {
  const url = secureUrl(env.LOG_INGEST_URL?.trim());
  const auth = env.LOG_INGEST_AUTH?.trim();
  if (!url || !auth) return undefined;
  return {
    url: url.href,
    headers: {
      Authorization: `Basic ${Buffer.from(auth).toString('base64')}`,
      'Content-Type': 'application/json',
      'X-P-Stream': 'cosmetic-backend',
    },
  };
}

/** 모든 로그를 Parseable로 보낸다. */
export class LogShipper extends BatchShipper<LogRow> {
  constructor(target?: ShipTarget) {
    super(target, 500, 5_000);
  }

  protected encode(batch: LogRow[]) {
    return JSON.stringify(batch);
  }
}
