import type { Scenario, Scene, Step, Target } from './flows';

export interface Finger {
  x: number;
  y: number;
  down: boolean;
}

interface Stage {
  frame: HTMLIFrameElement;
  signal: AbortSignal;
  onFinger: (finger: Finger | null) => void;
  onProgress: (done: number) => void;
  /** 준비하는 동안 화면을 가린다 */
  onHide: (hidden: boolean) => void;
}

const MOVE = 520;
const FORWARD = 4000;

/** 목업 안의 앱을 사람이 누르듯 차례로 누른다. 멈추면 AbortError를 던진다. */
export async function play(auto: Scenario['auto'], stage: Stage) {
  await open(auto, stage);
  for (const [i, step] of auto.steps.entries()) {
    await run(step, stage);
    stage.onProgress((i + 1) / auto.steps.length);
  }
}

/** 세부 상태로 바로 간다. 가는 길은 가려 두고 마지막 하나만 보여준다. */
export async function show(
  { steps = [], ...scene }: Omit<Scene, 'name'>,
  stage: Stage,
) {
  stage.onHide(steps.length > 1);
  await open(scene, stage);
  for (const step of steps.slice(0, -1)) await run(step, stage, true);
  stage.onHide(false);
  if (!steps.length) return;
  await sleep(500, stage.signal);
  await run(steps.at(-1)!, stage, true);
}

/** 시연용 기록을 새로 채우고 화면을 연다. 실제로 쓰던 저장과 리뷰는 건드리지 않는다. */
async function open(
  { path, me, draft }: Omit<Scene, 'name'>,
  { frame, signal }: Stage,
) {
  for (const [key, value] of [
    ['barm.demo.me', me],
    ['barm.demo.draft', draft],
  ] as const) {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  }
  const loaded = new Promise((done) =>
    frame.addEventListener('load', done, { once: true, signal }),
  );
  frame.contentWindow!.location.replace(path);
  await Promise.race([loaded, sleep(8000, signal)]);
  // 버튼이 눌리는 상태가 될 때까지 잠깐 기다린다
  await sleep(500, signal);
}

async function run(step: Step, stage: Stage, quick = false) {
  const { frame, signal, onFinger } = stage;
  const win = frame.contentWindow! as Window & typeof globalThis;

  if ('wait' in step) return sleep(step.wait, signal);

  if ('scroll' in step) {
    win.scrollBy({ top: step.scroll, behavior: 'smooth' });
    return sleep(700, signal);
  }

  if ('skip' in step) {
    const real = win.Date.now;
    win.Date.now = () => real() + step.skip * 1000;
    return;
  }

  if ('forward' in step) {
    onFinger(null);
    const real = win.Date.now;
    const from = real();
    win.Date.now = () =>
      from + (real() - from) * ((step.forward * 1000) / FORWARD);
    try {
      return await sleep(FORWARD + 600, signal);
    } finally {
      win.Date.now = real;
    }
  }

  const el = await find(
    frame,
    'tap' in step ? step.tap : { css: `[aria-label="${step.into}"]` },
    signal,
  );
  if (quick && 'tap' in step) {
    el.click();
    return sleep(150, signal);
  }
  await reveal(el, win, signal);
  // 사진 넣기는 보이지 않는 칸이라 그것을 감싼 버튼을 누르는 것처럼 보인다
  const box = (
    ('photo' in step && el.closest('label')) ||
    el
  ).getBoundingClientRect();
  const at = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  onFinger({ ...at, down: false });
  await sleep(MOVE, signal);
  onFinger({ ...at, down: true });
  await sleep(160, signal);
  if ('tap' in step) el.click();
  else el.focus({ preventScroll: true });
  onFinger({ ...at, down: false });

  if ('photo' in step) {
    const blob = await (await win.fetch(step.photo, { signal })).blob();
    const files = new win.DataTransfer();
    files.items.add(new win.File([blob], 'photo.webp', { type: blob.type }));
    (el as HTMLInputElement).files = files.files;
    el.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  if ('type' in step) {
    const field = el as HTMLInputElement | HTMLTextAreaElement;
    const proto =
      field.tagName === 'TEXTAREA'
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype;
    const write = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
    for (let n = 1; n <= step.type.length; n++) {
      write.call(field, step.type.slice(0, n));
      field.dispatchEvent(new win.Event('input', { bubbles: true }));
      await sleep(110, signal);
    }
    field.blur();
  }
  await sleep(480, signal);
}

async function find(
  frame: HTMLIFrameElement,
  target: Target,
  signal: AbortSignal,
) {
  for (let tries = 0; tries < 60; tries++) {
    const doc = frame.contentDocument!;
    const found =
      typeof target === 'string'
        ? [...doc.querySelectorAll<HTMLElement>('a, button')].filter(
            (el) =>
              el.textContent?.trim() === target || el.ariaLabel === target,
          )
        : [...doc.querySelectorAll<HTMLElement>(target.css)];
    const el = found.filter(
      (e) =>
        !e.closest('[data-ghost]') &&
        e.getClientRects().length &&
        !(e as HTMLButtonElement).disabled,
    )[typeof target === 'string' ? 0 : (target.nth ?? 0)];
    if (el) return el;
    await sleep(100, signal);
  }
  throw new Error(`시연할 곳을 찾지 못했어요: ${JSON.stringify(target)}`);
}

/** 위쪽 줄이나 아래 버튼에 가려져 있으면 보이는 곳까지 넘긴다 */
async function reveal(el: HTMLElement, win: Window, signal: AbortSignal) {
  const box = el.getBoundingClientRect();
  const hit = win.document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  );
  if (hit && (el.contains(hit) || hit.contains(el))) return;
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  await sleep(600, signal);
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((done, stop) => {
    if (signal.aborted) return stop(signal.reason);
    const quit = () => {
      clearTimeout(timer);
      stop(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', quit);
      done();
    }, ms);
    signal.addEventListener('abort', quit, { once: true });
  });
}
