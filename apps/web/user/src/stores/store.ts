import { useSyncExternalStore } from 'react';

/** 이 기기에만 남는 저장소. API를 연결하면 이 자리를 바꾼다. */
export function createStore<T extends object>(name: string, empty: T) {
  // 시연 목업 안에서는 따로 저장해, 직접 쓰던 기록과 섞이지 않는다
  const key =
    typeof document !== 'undefined' &&
    'framed' in document.documentElement.dataset
      ? name.replace('barm.', 'barm.demo.')
      : name;
  let current: T | null = null;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (current) return current;
    try {
      current = {
        ...empty,
        ...JSON.parse(localStorage.getItem(key) ?? '{}'),
      } as T;
    } catch {
      current = empty;
    }
    return current;
  };

  const update = (patch: Partial<T>) => {
    current = { ...read(), ...patch };
    try {
      localStorage.setItem(key, JSON.stringify(current));
    } catch {
      // 저장 공간을 쓸 수 없어도 이번 방문 동안은 유지된다
    }
    listeners.forEach((l) => l());
  };

  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };

  return {
    read,
    update,
    use: () => useSyncExternalStore(subscribe, read, () => empty),
    /** 저장된 값을 읽기 전인지 구분한다. 서버 화면에서는 false다. */
    useReady: () =>
      useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
      ),
  };
}
