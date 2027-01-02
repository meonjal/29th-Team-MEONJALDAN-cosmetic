import type { PhotoSource } from '@/DS';
import type { ComboStep } from '@/data/types';
import { createStore } from './store';

/** 올리기 전까지 쓰던 리뷰. 화면을 옮기거나 닫아도 남는다. */
export interface Draft {
  photos: PhotoSource[];
  steps: ComboStep[];
  results: string[];
  period: string | null;
  again: string | null;
  comment: string;
}

const EMPTY: Draft = {
  photos: [],
  steps: [],
  results: [],
  period: null,
  again: null,
  comment: '',
};
const store = createStore<Draft>('barm.draft', EMPTY);

export const useDraft = store.use;
export const useDraftReady = store.useReady;
export const updateDraft = store.update;
export const clearDraft = () => store.update(EMPTY);

/** 이미 있는 제품은 색상만 바꾼다 */
export function addSteps(added: ComboStep[]) {
  const steps = store
    .read()
    .steps.map((s) => added.find((a) => a.productId === s.productId) ?? s);
  updateDraft({
    steps: [
      ...steps,
      ...added.filter((a) => !steps.some((s) => s.productId === a.productId)),
    ],
  });
}
