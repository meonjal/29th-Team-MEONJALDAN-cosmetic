import { MediaBusy } from '../domain/media-upload';

export class MediaVerificationQueue {
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  async run<T>(verify: () => Promise<T>): Promise<T> {
    if (this.running < 2) this.running++;
    else await this.waitForSlot();
    try {
      return await verify();
    } finally {
      // 대기 요청에 자리를 직접 넘겨 새 요청이 앞지르지 않게 한다.
      const next = this.waiting.shift();
      if (next) next();
      else this.running--;
    }
  }

  private waitForSlot() {
    if (this.waiting.length >= 10) throw new MediaBusy();
    return new Promise<void>((resolve, reject) => {
      const resume = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.waiting.splice(this.waiting.indexOf(resume), 1);
        reject(new MediaBusy());
      }, 15000);
      this.waiting.push(resume);
    });
  }
}
