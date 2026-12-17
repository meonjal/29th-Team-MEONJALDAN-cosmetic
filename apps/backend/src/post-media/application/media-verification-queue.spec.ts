import { MediaBusy } from '../domain/media-upload';
import { MediaVerificationQueue } from './media-verification-queue';

function gateForTest() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('미디어 검증 대기열', () => {
  it('두 건만 실행하고 실패해도 대기 순서대로 자리를 넘긴다', async () => {
    const queue = new MediaVerificationQueue();
    const starts: number[] = [];
    const gates = Array.from({ length: 5 }, () => gateForTest());
    const jobs = gates.map((gate, index) =>
      queue.run(async () => {
        starts.push(index);
        await gate.promise;
      }),
    );
    expect(starts).toEqual([0, 1]);
    gates[1].reject(new Error('검증 실패'));
    await expect(jobs[1]).rejects.toThrow('검증 실패');
    expect(starts).toEqual([0, 1, 2]);
    gates[0].resolve();
    await jobs[0];
    expect(starts).toEqual([0, 1, 2, 3]);
    gates.slice(2).forEach((gate) => gate.resolve());
    await Promise.all(jobs.slice(2));
    expect(starts).toEqual([0, 1, 2, 3, 4]);
  });

  it('대기 한도와 시간을 넘기면 실행하지 않고 재시도를 허용한다', async () => {
    jest.useFakeTimers();
    try {
      const queue = new MediaVerificationQueue();
      const gate = gateForTest();
      const active = [
        queue.run(() => gate.promise),
        queue.run(() => gate.promise),
      ];
      const job = jest.fn(async () => 'ok');
      const waiting = Array.from({ length: 10 }, () =>
        expect(queue.run(job)).rejects.toBeInstanceOf(MediaBusy),
      );
      await expect(queue.run(job)).rejects.toBeInstanceOf(MediaBusy);
      jest.advanceTimersByTime(15000);
      await Promise.all(waiting);
      gate.resolve();
      await Promise.all(active);
      expect(job).not.toHaveBeenCalled();
      await expect(queue.run(job)).resolves.toBe('ok');
    } finally {
      jest.useRealTimers();
    }
  });
});
