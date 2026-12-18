import { ConsoleLogger, type OnApplicationShutdown } from '@nestjs/common';

const FLUSH_INTERVAL_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;
const TIMEOUT_MS = 5_000;
const SHUTDOWN_LIMIT_MS = 3_000;

export interface ShipTarget {
  url: string;
  headers: Record<string, string>;
}

/** 자격 증명이 평문으로 나가지 않도록 외부 주소는 HTTPS만 허용한다. */
export function secureUrl(value: string | undefined): URL | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  return url.protocol === 'https:' || (url.protocol === 'http:' && local)
    ? url
    : undefined;
}

/**
 * 기록을 메모리에 모아 외부 저장소로 보낸다.
 * 저장소가 멈춰도 요청 처리를 기다리게 하지 않고, 한도를 넘으면 오래된 기록부터 버린다.
 */
export abstract class BatchShipper<T> implements OnApplicationShutdown {
  // Nest 전역 Logger를 쓰면 전송 실패 로그가 다시 전송 대상이 된다.
  private readonly diagnostics = new ConsoleLogger(this.constructor.name);
  private pending: T[] = [];
  private timer?: NodeJS.Timeout;
  private sending?: Promise<boolean>;
  private failures = 0;
  private dropped = 0;
  private closed = false;
  private urgent = false;
  private readonly stop = new AbortController();

  constructor(
    private readonly target: ShipTarget | undefined,
    private readonly batchSize: number,
    private readonly maxPending: number,
  ) {}

  protected abstract encode(batch: T[]): string;

  get enabled() {
    return this.target !== undefined;
  }

  push(row: T) {
    if (!this.target || this.closed) return;
    this.pending.push(row);
    if (this.pending.length > this.maxPending) {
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
    const full = this.failures === 0 && this.pending.length >= this.batchSize;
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
    const batch = this.pending.splice(0, this.batchSize);
    this.sending = this.send(batch).finally(() => {
      this.sending = undefined;
      if (this.pending.length > 0) this.schedule();
    });
    return this.sending;
  }

  private async send(batch: T[]): Promise<boolean> {
    const { url, headers } = this.target as ShipTarget;
    let reason: string;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: this.encode(batch),
        redirect: 'error',
        signal: AbortSignal.any([
          AbortSignal.timeout(TIMEOUT_MS),
          this.stop.signal,
        ]),
      });
      await response.body?.cancel();
      if (response.ok) {
        if (this.failures > 0 || this.dropped > 0)
          this.diagnostics.log(`전송 재개 (유실 ${this.dropped}건)`);
        this.failures = 0;
        this.dropped = 0;
        return true;
      }
      reason = `HTTP ${response.status}`;
      // 본문이 거절된 묶음은 다시 보내도 실패하므로 뒤의 로그를 막지 않게 버린다.
      if (response.status === 400 || response.status === 413) {
        this.dropped += batch.length;
        this.diagnostics.warn(`${batch.length}건 거절 (${reason})`);
        return true;
      }
    } catch (error) {
      reason = error instanceof Error ? error.name : 'unknown';
    }
    this.pending.unshift(...batch);
    const overflow = this.pending.length - this.maxPending;
    if (overflow > 0) {
      this.pending.splice(0, overflow);
      this.dropped += overflow;
    }
    // 장애가 이어지는 동안 같은 경고를 반복하지 않는다.
    if (this.failures++ === 0)
      this.diagnostics.warn(`전송 실패, 재시도합니다. (${reason})`);
    return false;
  }
}
