import { ConsoleLogger, type OnApplicationShutdown } from '@nestjs/common';

const BATCH_SIZE = 500;
const MAX_PENDING = 5_000;
const FLUSH_INTERVAL_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;
const TIMEOUT_MS = 5_000;
const SHUTDOWN_LIMIT_MS = 3_000;

export type LogRow = Record<string, string | number | boolean | undefined>;
export interface LogIngestConfig {
  url: string;
  auth: string;
}

/** 두 값이 모두 있을 때만 켠다. 자격 증명이 평문으로 나가지 않도록 외부 주소는 HTTPS만 허용한다. */
export function logIngestConfig(
  env: NodeJS.ProcessEnv,
): LogIngestConfig | undefined {
  const url = env.LOG_INGEST_URL?.trim();
  const auth = env.LOG_INGEST_AUTH?.trim();
  if (!url || !auth || !URL.canParse(url)) return undefined;
  const { protocol, hostname } = new URL(url);
  const local = hostname === 'localhost' || hostname === '127.0.0.1';
  if (protocol !== 'https:' && !(protocol === 'http:' && local))
    return undefined;
  return { url, auth };
}

/**
 * 로그를 메모리에 모아 로그 저장소로 보낸다.
 * 저장소가 멈춰도 요청 처리를 기다리게 하지 않고, 한도를 넘으면 오래된 로그부터 버린다.
 */
export class LogShipper implements OnApplicationShutdown {
  // Nest 전역 Logger를 쓰면 전송 실패 로그가 다시 전송 대상이 된다.
  private readonly diagnostics = new ConsoleLogger('LogShipper');
  private pending: LogRow[] = [];
  private timer?: NodeJS.Timeout;
  private sending?: Promise<boolean>;
  private failures = 0;
  private dropped = 0;
  private closed = false;
  private urgent = false;
  private readonly stop = new AbortController();

  constructor(private readonly config?: LogIngestConfig) {}

  get enabled() {
    return this.config !== undefined;
  }

  push(row: LogRow) {
    if (!this.config || this.closed) return;
    this.pending.push(row);
    if (this.pending.length > MAX_PENDING) {
      this.pending.shift();
      this.dropped++;
    }
    this.schedule();
  }

  async onApplicationShutdown() {
    this.closed = true;
    clearTimeout(this.timer);
    const limit = setTimeout(() => this.stop.abort(), SHUTDOWN_LIMIT_MS);
    let sent = (await this.sending) ?? true;
    while (sent && this.pending.length > 0 && !this.stop.signal.aborted)
      sent = await this.flush();
    clearTimeout(limit);
  }

  /** 로그를 남긴 코드의 트랜잭션 안에서 전송하지 않도록 항상 타이머로 넘긴다. */
  private schedule() {
    if (this.sending || this.closed) return;
    const full = this.failures === 0 && this.pending.length >= BATCH_SIZE;
    if (this.timer && (!full || this.urgent)) return;
    clearTimeout(this.timer);
    this.urgent = full;
    const wait = full
      ? 0
      : Math.min(FLUSH_INTERVAL_MS * 2 ** this.failures, MAX_BACKOFF_MS);
    this.timer = setTimeout(() => void this.flush(), wait);
    this.timer.unref();
  }

  private flush(): Promise<boolean> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const batch = this.pending.splice(0, BATCH_SIZE);
    this.sending = this.send(batch).finally(() => {
      this.sending = undefined;
      if (this.pending.length > 0) this.schedule();
    });
    return this.sending;
  }

  private async send(batch: LogRow[]): Promise<boolean> {
    const { url, auth } = this.config as LogIngestConfig;
    let reason: string;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(auth).toString('base64')}`,
          'Content-Type': 'application/json',
          'X-P-Stream': 'cosmetic-backend',
        },
        body: JSON.stringify(batch),
        redirect: 'error',
        signal: AbortSignal.any([
          AbortSignal.timeout(TIMEOUT_MS),
          this.stop.signal,
        ]),
      });
      await response.body?.cancel();
      if (response.ok) {
        if (this.failures > 0 || this.dropped > 0)
          this.diagnostics.log(`로그 전송 재개 (유실 ${this.dropped}건)`);
        this.failures = 0;
        this.dropped = 0;
        return true;
      }
      reason = `HTTP ${response.status}`;
      // 본문이 거절된 묶음은 다시 보내도 실패하므로 뒤의 로그를 막지 않게 버린다.
      if (response.status === 400 || response.status === 413) {
        this.dropped += batch.length;
        this.diagnostics.warn(`로그 ${batch.length}건 거절 (${reason})`);
        return true;
      }
    } catch (error) {
      reason = error instanceof Error ? error.name : 'unknown';
    }
    this.pending.unshift(...batch);
    const overflow = this.pending.length - MAX_PENDING;
    if (overflow > 0) {
      this.pending.splice(0, overflow);
      this.dropped += overflow;
    }
    // 장애가 이어지는 동안 같은 경고를 반복하지 않는다.
    if (this.failures++ === 0)
      this.diagnostics.warn(`로그 전송 실패, 재시도합니다. (${reason})`);
    return false;
  }
}
