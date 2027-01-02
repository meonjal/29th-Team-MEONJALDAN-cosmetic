'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { Icon } from './Icon';
import { Photo, type PhotoSource } from './Photo';
import styles from './PhotoViewer.module.css';

const ZOOM = 2.5;

interface Props {
  photos: PhotoSource[];
  /** 처음 보여줄 사진 */
  start: number;
  /** 사진을 읽어 줄 이름. 뒤에 번호가 붙는다. */
  label: string;
  onClose: () => void;
}

/** 사진을 화면 가득 크게 본다. 옆으로 넘기고, 누르면 그 자리를 더 크게 본다. 열려 있는 동안에만 렌더링한다. */
export function PhotoViewer({ photos, start, label, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const [now, setNow] = useState(start);
  const [closing, setClosing] = useState(false);
  /** 크게 보는 중이면 누른 자리. 사진 칸을 1로 본 값이다. */
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);

  const go = useCallback(
    (to: number, smooth = true) => {
      const el = row.current;
      if (!el || to < 0 || to >= photos.length) return;
      setSpot(null);
      el.scrollTo({
        left: to * el.clientWidth,
        behavior:
          smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'smooth'
            : 'instant',
      });
    },
    [photos.length],
  );

  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    el?.focus();
    go(start, false);
    // 뒤 화면이 같이 움직이지 않게 한다
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
      el?.close();
    };
  }, [go, start]);

  // 누른 자리가 화면 가운데에 오게 한다
  useLayoutEffect(() => {
    const slide = row.current?.children[now];
    if (!slide || !spot) return;
    slide.scrollTo(
      spot.x * slide.scrollWidth - slide.clientWidth / 2,
      spot.y * slide.scrollHeight - slide.clientHeight / 2,
    );
  }, [now, spot]);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, 160);
    return () => clearTimeout(timer);
  }, [closing, onClose]);

  const zoom = (e: MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    // 키보드로 누르면 자리가 없어 가운데를 본다
    setSpot(
      spot
        ? null
        : e.detail
          ? {
              x: (e.clientX - box.left) / box.width,
              y: (e.clientY - box.top) / box.height,
            }
          : { x: 0.5, y: 0.5 },
    );
  };

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={styles.viewer}
      data-closing={closing || undefined}
      aria-label={`${label} 크게 보기`}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!step || spot) return;
        e.preventDefault();
        go(now + step);
      }}
    >
      <header className={styles.head}>
        {photos.length > 1 && (
          <p aria-live="polite">
            {now + 1} / {photos.length}
          </p>
        )}
        <button
          type="button"
          aria-label="닫기"
          onClick={() => setClosing(true)}
        >
          <Icon name="close-white" scale={1.3} />
        </button>
      </header>
      <ul
        ref={row}
        className={styles.row}
        data-zoomed={spot ? true : undefined}
        onScroll={(e) => {
          if (e.target === e.currentTarget && !spot)
            setNow(
              Math.round(
                e.currentTarget.scrollLeft / e.currentTarget.clientWidth,
              ),
            );
        }}
      >
        {photos.map((p, i) => {
          const zoomed = i === now && !!spot;
          return (
            <li key={i} inert={i !== now}>
              <button
                type="button"
                className={styles.photo}
                data-crop={!!p.crop || undefined}
                data-zoomed={zoomed || undefined}
                style={
                  {
                    '--zoom': zoomed ? ZOOM : 1,
                    '--x': `${(spot?.x ?? 0.5) * 100}%`,
                    '--y': `${(spot?.y ?? 0.5) * 100}%`,
                  } as CSSProperties
                }
                aria-label={`${label} ${i + 1} ${zoomed ? '원래 크기로' : '더 크게'}`}
                onClick={zoom}
              >
                {p.crop ? <Photo photo={p} /> : <img src={p.src} alt="" />}
              </button>
            </li>
          );
        })}
      </ul>
      {photos.length > 1 && (
        <div className={styles.thumbs}>
          {photos.map((p, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${label} ${i + 1}`}
              aria-current={i === now || undefined}
              onClick={() => go(i)}
            >
              <Photo photo={p} />
            </button>
          ))}
        </div>
      )}
    </dialog>
  );
}
