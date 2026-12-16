// 전달 헤더로 접속자를 추정하지 않는다. 동일 프록시를 쓰는 계정의 한도를 분리한다.
type Window = { until: number; count: number };
export class AdminRequestLimit {
  private readonly windows = new Map<string, Window>();
  accept(peer: string, raw: unknown, now = Date.now()) {
    const id =
      typeof raw === 'string' && raw.length <= 50
        ? raw.trim().toLowerCase()
        : '';
    const account = /^[a-z0-9._-]{1,50}$/.test(id) ? id : '<invalid>';
    // 모두 1분 고정 창이므로 삽입 순서대로 만료된다.
    for (const [key, entry] of this.windows) {
      if (entry.until > now) break;
      this.windows.delete(key);
    }
    const pair = peer + '/' + account;
    const local = this.windows.get(pair) ?? { until: now + 60000, count: 0 };
    const total = this.windows.get(peer) ?? { until: now + 60000, count: 0 };
    if (local.count >= 40 || total.count >= 240) return false;
    if (this.windows.size >= 10000 && !this.windows.has(pair)) return false;
    local.count++;
    total.count++;
    this.windows.set(peer, total);
    this.windows.set(pair, local);
    return true;
  }
}
