import Link from 'next/link';
import type { ReactNode } from 'react';
import { Meta } from './Meta';
import { Photo, type PhotoSource } from './Photo';
import styles from './PhotoCard.module.css';

interface Props {
  href: string;
  photo?: PhotoSource;
  title: string;
  meta: string[];
  /** 크게 보여줄 때 제목 위에 적는 말 */
  eyebrow?: string;
  /** large는 홈 맨 위에서 옆으로 넘기는 카드, small은 두 줄로 놓는 카드 */
  size?: 'large' | 'small';
  /** 왼쪽 위 순위 배지 */
  rank?: number;
  /** 오른쪽 위 버튼 */
  action?: ReactNode;
}

export function PhotoCard({
  href,
  photo,
  title,
  meta,
  eyebrow,
  size = 'small',
  rank,
  action,
}: Props) {
  return (
    <article className={styles.card} data-size={size}>
      <Link href={href}>
        <span className={styles.photo}>{photo && <Photo photo={photo} />}</span>
        {rank && (
          <span className={styles.rank}>
            {rank}
            <span className="sr-only">위</span>
          </span>
        )}
        <span className={styles.text}>
          {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
          <strong>{title}</strong>
          <Meta items={meta} small={size === 'small'} />
        </span>
      </Link>
      {action && <div className={styles.action}>{action}</div>}
    </article>
  );
}

/** 카드나 동그란 버튼을 옆으로 넘겨 본다 */
export const Row = ({
  gap = 12,
  start = 12,
  children,
}: {
  gap?: number;
  start?: number;
  children: ReactNode;
}) => (
  <div
    className={styles.row}
    style={{
      gap,
      paddingInline: `${start}px 12px`,
      scrollPaddingInline: start,
    }}
  >
    {children}
  </div>
);

/** 카드를 두 줄로 놓는다 */
export const Grid = ({ children }: { children: ReactNode }) => (
  <div className={styles.grid}>{children}</div>
);
