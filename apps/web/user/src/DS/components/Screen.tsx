import type { ReactNode } from 'react';
import styles from './Screen.module.css';

interface ScreenProps {
  /** 위쪽에서 번지는 핑크. landing은 랜딩과 로그인, home은 홈에만 깐다. */
  glow?: 'landing' | 'home';
  children: ReactNode;
}

export function Screen({ glow, children }: ScreenProps) {
  return (
    <main className={styles.screen}>
      {glow && (
        <div className={styles.glow} data-glow={glow}>
          {glow === 'landing' ? (
            // 왼쪽과 오른쪽이 따로 일렁이도록 같은 그림을 반씩 나눠 쓴다
            <>
              <img
                src="/brand/glow-landing.svg"
                alt=""
                width={455}
                height={437}
              />
              <img
                src="/brand/glow-landing.svg"
                alt=""
                width={455}
                height={437}
              />
            </>
          ) : (
            <img src="/brand/glow.svg" alt="" width={721} height={690} />
          )}
        </div>
      )}
      {children}
    </main>
  );
}

/** 화면 맨 위 한 줄. 왼쪽부터 놓고, 마지막 글자는 오른쪽 끝으로 간다. gap은 아래 내용과의 간격이다. */
export const TopBar = ({
  gap = 16,
  children,
}: {
  gap?: number;
  children: ReactNode;
}) => (
  <div className={styles.top} style={{ marginBottom: gap }}>
    {children}
  </div>
);

/** 화면 아래에 붙어 있는 버튼 자리. Screen의 마지막에 놓는다. enter는 화면을 보는 도중에 나타날 때 쓴다. */
export const Bottom = ({
  enter,
  children,
}: {
  enter?: boolean;
  children: ReactNode;
}) => (
  <div className={styles.bottom} data-enter={enter || undefined}>
    {children}
  </div>
);
