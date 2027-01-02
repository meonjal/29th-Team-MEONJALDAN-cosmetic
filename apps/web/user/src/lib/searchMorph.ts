/**
 * 홈의 동그란 검색 버튼과 검색 화면의 검색칸이 하나처럼 늘어나고 줄어든다.
 * 두 화면은 따로 그려지므로, 떠나는 쪽이 자리를 남기고 들어오는 쪽이 이어받아 움직인다.
 */
const GROW = 480;
const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

let leavingHome:
  | { at: number; button: DOMRect; ghost: HTMLElement; restore: () => void }
  | undefined;
let leavingSearch: { at: number; field: DOMRect } | undefined;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 검색칸 자리에 흰 알약을 띄우고 보이는 범위만 바꾼다. 늘이지 않으므로 둥근 끝과 돋보기가 찌그러지지 않는다. */
function pill(
  field: DOMRect,
  button: DOMRect,
  icon: DOMRect,
  grow: boolean,
  target: HTMLElement,
) {
  // 빠르게 오갔을 때 앞의 것이 남지 않게 한다
  document.querySelector('[data-search-pill]')?.remove();
  const el = document.createElement('div');
  el.dataset.searchPill = '';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, {
    position: 'fixed',
    zIndex: '5',
    left: `${field.left}px`,
    top: `${field.top}px`,
    width: `${field.width}px`,
    height: `${field.height}px`,
    background: 'var(--surface)',
    pointerEvents: 'none',
  });
  const glass = document.createElement('img');
  glass.src = '/icons/search.svg';
  glass.alt = '';
  const size = 18;
  Object.assign(glass.style, {
    position: 'absolute',
    width: `${size}px`,
    height: `${size}px`,
    left: `${icon.left + icon.width / 2 - field.left - size / 2}px`,
    top: `${(field.height - size) / 2}px`,
  });
  el.append(glass);
  document.body.append(el);

  const round = `${field.height / 2}px`;
  const small = {
    clipPath: `inset(0 ${field.right - button.right}px 0 ${button.left - field.left}px round ${round})`,
    transform: `translateY(${button.top - field.top}px)`,
  };
  const wide = { clipPath: `inset(0 0 0 0 round ${round})`, transform: 'none' };
  const atButton = {
    transform: `translateX(${button.left + button.width / 2 - icon.left - icon.width / 2}px)`,
  };
  const atField = { transform: 'none' };
  const timing = { duration: GROW, easing: EASE, fill: 'both' } as const;
  glass.animate(grow ? [atButton, atField] : [atField, atButton], timing);
  target.style.opacity = '0';
  el.animate(grow ? [small, wide] : [wide, small], timing).onfinish = () => {
    target.style.opacity = '';
    // 알약이 걷히면서 아래의 진짜 검색칸(안내 글)이나 버튼이 드러난다
    el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 160,
      fill: 'forwards',
    }).onfinish = () => el.remove();
  };
}

/** 검색 버튼을 누를 때: 지금 화면을 그대로 떠 두었다가 다음 화면 위에서 옅어지게 한다 */
export function leaveHome(button: HTMLElement) {
  if (still()) return;
  const screen = button.closest('main')!;
  const copy = screen.cloneNode(true) as HTMLElement;
  copy.querySelector<HTMLElement>('a[href="/search"]')!.style.visibility =
    'hidden';
  const ghost = document.createElement('div');
  ghost.inert = true;
  ghost.dataset.ghost = '';
  Object.assign(ghost.style, {
    position: 'fixed',
    zIndex: '4',
    inset: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
  });
  ghost.append(copy);
  // 복사본은 넘겨 둔 위치를 잊으므로 붙인 뒤에 되돌린다
  const top = window.scrollY;
  const copies = copy.querySelectorAll('*');
  const moved = [...screen.querySelectorAll('*')].flatMap((el, i) =>
    el.scrollLeft ? [[copies[i], el.scrollLeft] as const] : [],
  );
  const restore = () => {
    ghost.scrollTop = top;
    for (const [el, left] of moved) el.scrollTo({ left, behavior: 'instant' });
  };
  leavingHome = {
    at: performance.now(),
    button: button.getBoundingClientRect(),
    ghost,
    restore,
  };
}

/** 검색 화면이 뜰 때 */
export function enterSearch(field: HTMLElement) {
  const from = leavingHome;
  leavingHome = undefined;
  if (!from || performance.now() - from.at > 5000) return;
  const { ghost } = from;
  document.body.append(ghost);
  from.restore();
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 260,
    easing: 'ease-out',
    fill: 'forwards',
  }).onfinish = () => ghost.remove();
  field.previousElementSibling?.animate(
    [
      { opacity: 0, transform: 'scale(0.8)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 300, delay: 120, easing: EASE, fill: 'backwards' },
  );
  pill(
    field.getBoundingClientRect(),
    from.button,
    field.lastElementChild!.getBoundingClientRect(),
    true,
    field,
  );
}

/** 검색 화면이 사라지기 직전. 뒤로 버튼과 휴대폰의 뒤로 가기 모두 지나간다. */
export function leaveSearch(field: HTMLElement) {
  leavingSearch = {
    at: performance.now(),
    field: field.getBoundingClientRect(),
  };
}

/** 홈이 뜰 때. 검색에서 바로 돌아온 경우에만 움직인다. */
export function enterHome(button: HTMLElement) {
  const from = leavingSearch;
  leavingSearch = undefined;
  if (
    !from ||
    !from.field.width ||
    performance.now() - from.at > 300 ||
    still()
  )
    return;
  const icon = new DOMRect(from.field.right - 36, from.field.top + 12, 20, 20);
  pill(from.field, button.getBoundingClientRect(), icon, false, button);
}
