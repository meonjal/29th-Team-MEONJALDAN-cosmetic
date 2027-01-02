import Link from 'next/link';
import type { ReactNode } from 'react';
import { Meta } from './Meta';
import { Photo, type PhotoSource } from './Photo';
import styles from './ListItem.module.css';

interface Props {
  title: string;
  meta: string[];
  /** 사진. 없으면 art를 쓴다. */
  photo?: PhotoSource;
  /** 사진 자리에 넣는 그림이나 아이콘 */
  art?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** onClick으로 고르는 줄이면 골랐는지 */
  pressed?: boolean;
  /** 오른쪽 끝: 저장, 화살표, 고르기, 지우기 */
  trailing?: ReactNode;
  /** 검색 결과처럼 촘촘한 목록 */
  small?: boolean;
}

/** 조합이나 제품 한 줄. List 안에 놓으면 사이에 선이 생긴다. */
export function ListItem({
  title,
  meta,
  photo,
  art,
  href,
  onClick,
  pressed,
  trailing,
  small,
}: Props) {
  const inside = (
    <>
      <span className={styles.thumb}>
        {photo ? <Photo photo={photo} /> : art}
      </span>
      <span className={styles.text}>
        <strong>{title}</strong>
        {meta.length > 0 && <Meta items={meta} small={small} />}
      </span>
    </>
  );
  return (
    <div className={styles.item} data-small={small || undefined}>
      {href ? (
        <Link href={href} className={styles.main}>
          {inside}
        </Link>
      ) : onClick ? (
        <button
          type="button"
          className={styles.main}
          aria-pressed={pressed}
          onClick={onClick}
        >
          {inside}
        </button>
      ) : (
        <div className={styles.main}>{inside}</div>
      )}
      {trailing}
    </div>
  );
}

export const List = ({
  children,
  plain = false,
}: {
  children: ReactNode;
  plain?: boolean;
}) => (
  <ul className={styles.list} data-plain={plain || undefined}>
    {children}
  </ul>
);
