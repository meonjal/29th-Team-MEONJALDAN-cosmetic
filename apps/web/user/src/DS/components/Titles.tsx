import type { ReactNode } from 'react';
import styles from './Titles.module.css';

/** 화면에서 가장 큰 제목. 줄바꿈은 그대로 지킨다. */
export function PageTitle({
  children,
  description,
  small = false,
}: {
  children: ReactNode;
  description?: string;
  small?: boolean;
}) {
  return (
    <div className={styles.page} data-small={small || undefined}>
      <h1>{children}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}

/** 카드 밖에 놓는 묶음 제목. side는 제목 옆 작은 설명, action은 오른쪽 끝. */
export function SectionTitle({
  children,
  side,
  action,
  large = false,
}: {
  children: ReactNode;
  side?: string;
  action?: ReactNode;
  large?: boolean;
}) {
  return (
    <div className={styles.section} data-large={large || undefined}>
      <h2>{children}</h2>
      {side && <span>{side}</span>}
      {action && <div>{action}</div>}
    </div>
  );
}
