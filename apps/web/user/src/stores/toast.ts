import { useSyncExternalStore } from 'react';

interface Shown {
  /** 같은 말을 다시 띄워도 새로 올라오게 한다 */
  id: number;
  message: string;
  leaving: boolean;
}

const LEAVE = 200;
let shown: Shown | null = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();

const show = (next: Shown | null) => {
  shown = next;
  listeners.forEach((l) => l());
};

/** 화면 아래에 잠깐 알려준다. 다른 화면으로 넘어가도 이어서 보인다. 글이 길면 조금 더 머문다. */
export function toast(message: string) {
  clearTimeout(timer);
  const id = (shown?.id ?? 0) + 1;
  show({ id, message, leaving: false });
  timer = setTimeout(
    () => {
      show({ id, message, leaving: true });
      timer = setTimeout(() => show(null), LEAVE);
    },
    1400 + message.length * 60,
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useToast = () =>
  useSyncExternalStore(
    subscribe,
    () => shown,
    () => null,
  );
