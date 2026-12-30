import type { ComboStep } from '../data/types';

/** 후기에 적힌 말을 따라 할 말로 바꾼다 */
const HOW: Record<string, string> = {
  '바로 이어서': '마르기 전에 바로 다음으로 넘어가요',
  '두 번 덧발랐어요': '두 번 덧발라요',
  '두 번 발랐어요': '두 번 발라요',
  '휴지로 닦았어요': '바르고 휴지로 닦아요',
};

export interface Guide {
  /** 어떻게 바르는지 */
  how: string;
  /** 바르고 나서 기다릴 시간(초). 없으면 0 */
  wait: number;
  /** 바른 다음 누르는 말 */
  done: string;
}

export function guideOf({ note }: ComboStep): Guide {
  const timed = note?.match(/^(\d+)분 (기다렸|올렸)어요$/);
  if (timed) {
    const [, minutes, verb] = timed;
    const on = verb === '올렸';
    return {
      how: on ? `${minutes}분 올려 두어요` : `바르고 ${minutes}분 기다려요`,
      wait: Number(minutes) * 60,
      done: on ? '올렸어요' : '발랐어요',
    };
  }
  return {
    how: note ? (HOW[note] ?? note) : '편하게 발라요',
    wait: 0,
    done: '발랐어요',
  };
}

/** 90초를 1:30으로 적는다 */
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** 따라 바른 순서를 내 리뷰로 옮긴다. 기다리지 않고 넘긴 단계에는 기다렸다고 적지 않는다. */
export const stepsToReview = (
  steps: ComboStep[],
  skipped: number[],
): ComboStep[] =>
  steps.map(({ note, ...step }, i) =>
    note && !skipped.includes(i) ? { ...step, note } : step,
  );
