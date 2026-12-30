const FLIGHT = 620;

/** 방금 누른 책갈피가 포물선을 그리며 아래 메뉴의 저장 탭으로 쏙 들어간다. 메뉴가 없는 화면에서는 아무 일도 없다. */
export function flyToSaved(button: HTMLElement) {
  const tab = document.querySelector<HTMLElement>('nav a[href="/saved"] img');
  if (!tab || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const center = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const from = center(button);
  const to = center(tab);

  const size = tab.offsetWidth;
  const mark = document.createElement('img');
  mark.src = '/icons/save-on.svg';
  mark.alt = '';
  Object.assign(mark.style, {
    position: 'fixed',
    zIndex: '10',
    left: `${-size / 2}px`,
    top: `${-size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    pointerEvents: 'none',
  });
  document.body.append(mark);

  // 살짝 떠올랐다가 떨어지도록 출발점보다 위를 거쳐 간다
  const peak = {
    x: from.x + (to.x - from.x) * 0.35,
    y: Math.min(from.y, to.y) - 70,
  };
  const path = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    const at = (a: number, b: number, c: number) =>
      (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
    const scale = 1 + 0.5 * Math.sin(Math.PI * t);
    return {
      transform: `translate(${at(from.x, peak.x, to.x)}px, ${at(from.y, peak.y, to.y)}px) rotate(${-14 * Math.sin(Math.PI * t)}deg) scale(${scale})`,
    };
  });
  const flight = mark.animate(path, {
    duration: FLIGHT,
    easing: 'cubic-bezier(0.45, 0.05, 0.6, 1)',
    fill: 'forwards',
  });
  flight.oncancel = () => mark.remove();
  flight.onfinish = () => {
    const end = `translate(${to.x}px, ${to.y}px)`;
    mark.animate(
      [
        { transform: `${end} scale(1)`, opacity: 1 },
        { transform: `${end} translateY(3px) scale(0.45)`, opacity: 0 },
      ],
      { duration: 220, easing: 'ease-in', fill: 'forwards' },
    ).onfinish = () => mark.remove();
    // 받은 탭은 눌렸다가 통 튀어 오른다
    tab.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(3px) scale(1.12, 0.78)', offset: 0.25 },
        { transform: 'translateY(-4px) scale(0.94, 1.16)', offset: 0.55 },
        { transform: 'none' },
      ],
      { duration: 460, easing: 'ease-out' },
    );
  };
}
