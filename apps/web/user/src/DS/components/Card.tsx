import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './Card.module.css';

interface Props {
  icon: IconName;
  title: string;
  /** 오른쪽 작은 글자 */
  side?: string;
  /** 채워야 넘어갈 수 있는 칸. 오른쪽에 '필수'라고 적는다. */
  required?: boolean;
  /** 주면 오른쪽 글자가 전체 보기 링크가 된다 */
  href?: string;
  children: ReactNode;
}

/** 작은 아이콘 제목이 있는 흰 카드. 화면의 내용은 대부분 이 카드로 묶는다. */
export function Card({ icon, title, side, required, href, children }: Props) {
  return (
    <section className={styles.card}>
      <header className={styles.head}>
        <Icon name={icon} box={16} />
        <h2>{title}</h2>
        {required && (
          <span className={styles.side} data-required>
            필수
          </span>
        )}
        {side && !href && <span className={styles.side}>{side}</span>}
        {side && href && (
          <Link
            href={href}
            className={styles.side}
            aria-label={`${title} ${side} 모두 보기`}
          >
            {side}
            <Icon name="chevron-small" box={12} />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** 카드를 같은 간격으로 쌓는다. loose는 내 정보처럼 고르는 화면에서 쓴다. */
export const Cards = ({
  loose = false,
  children,
}: {
  loose?: boolean;
  children: ReactNode;
}) => (
  <div className={styles.cards} data-loose={loose || undefined}>
    {children}
  </div>
);
