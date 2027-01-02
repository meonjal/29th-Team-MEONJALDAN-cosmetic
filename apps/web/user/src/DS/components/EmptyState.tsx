import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

/** 보여줄 것이 없을 때. children에는 다음에 할 일을 버튼 하나로 넣는다. */
export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <h2>{title}</h2>
      <p>{description}</p>
      {children && <div>{children}</div>}
    </div>
  );
}
