import { useEffect, type RefObject } from 'react';

/** 손을 뗀 뒤 이만큼 조용하면 멈춘 것으로 본다 (ms) */
const QUIET = 90;
/** 끌려가는 시간 (ms) */
const PULL = 340;
/** 붙는 자리를 이만큼 지나쳐도 다시 끌어온다. 더 내려가면 목록을 읽는 중이라 놓아준다. */
const REACH = 90;

/** 멈춘 자리 y에서 끌려갈 곳. 그대로 두면 되면 null. */
export function magnet(y: number, pin: number, down: boolean) {
  if (y <= 0 || y > pin + REACH) return null;
  // 가던 쪽으로 조금 더 쉽게 붙는다
  const target = y > pin * (down ? 0.3 : 0.7) ? pin : 0;
  return Math.abs(target - y) < 1 ? null : target;
}

/** 화면을 내리다 멈추면 목록의 처음이, 올리다 멈추면 화면의 처음이 자석처럼 붙는다 */
export function useMagnet(list: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    let frame = 0;
    let touching = false;
    let down = true;
    let before = window.scrollY;

    const pull = () => {
      const el = list.current;
      if (!el || touching) return;
      const from = window.scrollY;
      const pin = Math.round(
        el.getBoundingClientRect().top +
          from -
          parseFloat(getComputedStyle(el).scrollMarginTop),
      );
      const to = magnet(from, pin, down);
      if (
        to === null ||
        pin > document.documentElement.scrollHeight - window.innerHeight
      )
        return;
      const start = performance.now();
      let at = from;
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / PULL));
        // 탭을 바꾸는 등 다른 이유로 화면이 움직였으면 그쪽을 따른다
        if (Math.abs(window.scrollY - at) > 2) {
          frame = 0;
          return wait();
        }
        // 처음에 확 끌리고 끝에서 착 멈춘다
        at = from + (to - from) * (1 - (1 - t) ** 4);
        window.scrollTo(0, at);
        frame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      frame = requestAnimationFrame(step);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(pull, QUIET);
    };
    const onScroll = () => {
      const y = window.scrollY;
      if (y !== before) down = y > before;
      before = y;
      if (!frame) wait();
    };
    // 끌려가는 중에도 손을 대면 바로 놓아준다
    const release = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      wait();
    };
    const hold = () => {
      touching = true;
      release();
    };
    const letGo = (e: TouchEvent) => {
      touching = e.touches.length > 0;
      wait();
    };

    const passive = { passive: true };
    window.addEventListener('scroll', onScroll, passive);
    window.addEventListener('wheel', release, passive);
    window.addEventListener('touchstart', hold, passive);
    window.addEventListener('touchend', letGo, passive);
    window.addEventListener('touchcancel', letGo, passive);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchstart', hold);
      window.removeEventListener('touchend', letGo);
      window.removeEventListener('touchcancel', letGo);
    };
  }, [list]);
}
