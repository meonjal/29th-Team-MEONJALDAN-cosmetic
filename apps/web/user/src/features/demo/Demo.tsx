'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/DS';
import { DESKTOP, screenOf } from '@/lib/demo';
import { HOME, SCENARIOS, type Scenario, type Scene } from './flows';
import { play, show, type Finger } from './player';
import styles from './demo.module.css';

/** 목업의 바깥 크기. 창이 낮으면 이만큼이 다 보이게 줄인다. */
const PHONE = 836;

/** 컴퓨터에서 여는 시연 화면. 가운데 휴대폰 안에서 진짜 앱이 돌아간다. */
export function Demo() {
  const frame = useRef<HTMLIFrameElement>(null);
  const running = useRef<AbortController>(undefined);
  const [src, setSrc] = useState<string>();
  const [scale, setScale] = useState(1);
  /** 지금 보여주는 세부 상태. 휴대폰을 직접 누르면 풀린다. */
  const [scene, setScene] = useState<string>();
  const [playing, setPlaying] = useState<string>();
  const [hidden, setHidden] = useState(false);
  const [progress, setProgress] = useState(0);
  const [finger, setFinger] = useState<Finger | null>(null);

  const stop = useCallback(() => {
    running.current?.abort();
    running.current = undefined;
    setPlaying(undefined);
    setFinger(null);
    setHidden(false);
  }, []);

  useEffect(() => {
    const at = screenOf(new URLSearchParams(location.search).get('at'));
    const desktop = matchMedia(DESKTOP);
    const fit = () => setScale(Math.min(1, (innerHeight - 48) / PHONE));
    const leave = () => {
      if (!desktop.matches)
        location.replace(frame.current?.contentWindow?.location.pathname ?? at);
    };
    fit();
    setSrc(at);
    addEventListener('resize', fit);
    desktop.addEventListener('change', leave);
    return () => {
      running.current?.abort();
      removeEventListener('resize', fit);
      desktop.removeEventListener('change', leave);
    };
  }, []);

  // 목업 안을 직접 누르면 시연을 멈추고 넘겨준다
  const listen = () => {
    const win = frame.current!.contentWindow!;
    win.addEventListener('wheel', (e) => e.isTrusted && stop(), {
      capture: true,
      passive: true,
    });
    win.addEventListener(
      'pointerdown',
      (e) => {
        if (!e.isTrusted) return;
        stop();
        setScene(undefined);
      },
      true,
    );
  };

  const begin = async (
    work: (stage: Parameters<typeof play>[1]) => Promise<void>,
  ) => {
    stop();
    const mine = new AbortController();
    running.current = mine;
    try {
      await work({
        frame: frame.current!,
        signal: mine.signal,
        onFinger: setFinger,
        onProgress: setProgress,
        onHide: setHidden,
      });
    } catch (e) {
      if (!mine.signal.aborted) console.error(e);
    }
    if (running.current === mine) stop();
  };

  const go = (id: string, target: Scene) => {
    begin((stage) => show(target, stage));
    setScene(id);
  };
  const auto = ({ name, auto }: Scenario) => {
    begin((stage) => play(auto, stage));
    setProgress(0);
    setScene(undefined);
    setPlaying(name);
  };

  return (
    <main
      className={styles.stage}
      style={{ '--scale': scale } as React.CSSProperties}
    >
      <div className={styles.place}>
        <div className={styles.phone}>
          <div className={styles.screen}>
            {src && (
              <iframe
                ref={frame}
                src={src}
                title="바름 앱"
                data-hidden={hidden || undefined}
                onLoad={listen}
              />
            )}
            <div className={styles.status} aria-hidden="true">
              <span>9:41</span>
              <i />
              <svg
                width="68"
                height="14"
                viewBox="0 0 68 14"
                fill="currentColor"
              >
                <rect y="8" width="3" height="5" rx="1" />
                <rect x="5" y="6" width="3" height="7" rx="1" />
                <rect x="10" y="3.5" width="3" height="9.5" rx="1" />
                <rect x="15" y="1" width="3" height="12" rx="1" />
                <path d="M31 2.2c2.4 0 4.6.9 6.3 2.5l1.1-1.2A10.7 10.7 0 0 0 31 .6c-2.8 0-5.4 1.1-7.4 2.9l1.1 1.2A9.2 9.2 0 0 1 31 2.2Zm0 3.9c1.4 0 2.6.5 3.6 1.4l1.1-1.2A6.9 6.9 0 0 0 31 4.4c-1.8 0-3.5.7-4.7 1.9l1.1 1.2c1-.9 2.2-1.4 3.6-1.4Zm2 3.2a3 3 0 0 0-4 0l2 2.2 2-2.2Z" />
                <rect
                  x="43.5"
                  y="1.5"
                  width="21"
                  height="11"
                  rx="3.5"
                  fill="none"
                  stroke="currentColor"
                  opacity="0.4"
                />
                <rect x="45" y="3" width="18" height="8" rx="2" />
                <path
                  d="M66 5v4c.8-.3 1.3-1.1 1.3-2S66.8 5.300 66 5Z"
                  opacity="0.4"
                />
              </svg>
            </div>
            <div className={styles.home} aria-hidden="true" />
            {finger && (
              <div
                className={styles.finger}
                data-down={finger.down || undefined}
                style={{ transform: `translate(${finger.x}px, ${finger.y}px)` }}
                aria-hidden="true"
              >
                <i />
              </div>
            )}
          </div>
        </div>
      </div>
      <aside className={styles.panel}>
        <div className={styles.scroll}>
          <h1>
            <img
              src="/brand/logo-small.svg"
              alt="바름"
              width={88}
              height={32}
            />
          </h1>
          <p>보고 싶은 상황을 누르면 바로 열려요</p>
          <button
            type="button"
            className={styles.first}
            aria-pressed={scene === HOME.name}
            onClick={() => go(HOME.name, HOME)}
          >
            <i>0</i>
            {HOME.name}
          </button>
          {SCENARIOS.map((s, n) => (
            <details key={s.name} open={n < 2}>
              <summary>
                <b>{n + 1}</b>
                {s.name}
                <em>{s.scenes.length}</em>
                <Icon name="chevron" box={16} />
              </summary>
              <ul>
                <li>
                  <button
                    type="button"
                    data-auto
                    aria-pressed={playing === s.name}
                    onClick={() => (playing === s.name ? stop() : auto(s))}
                  >
                    {playing === s.name && (
                      <span
                        className={styles.bar}
                        style={{ transform: `scaleX(${progress})` }}
                      />
                    )}
                    <i>
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        {playing === s.name ? (
                          <rect x="1" y="1" width="8" height="8" rx="2" />
                        ) : (
                          <path d="M2 1.6v6.8c0 .6.7 1 1.2.7l5.3-3.4a.8.8 0 0 0 0-1.4L3.2.9C2.7.6 2 1 2 1.6Z" />
                        )}
                      </svg>
                    </i>
                    {playing === s.name ? '멈추기' : '처음부터 자동으로 보기'}
                  </button>
                </li>
                {s.scenes.map((v, i) => {
                  const id = `${s.name}/${v.name}`;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-pressed={scene === id}
                        onClick={() => go(id, v)}
                      >
                        <i>{i + 1}</i>
                        {v.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </div>
      </aside>
    </main>
  );
}
