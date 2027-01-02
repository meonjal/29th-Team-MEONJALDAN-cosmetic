import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './Tile.module.css';

interface Props {
  name: string;
  shape?: 'round' | 'square';
  onClick?: () => void;
  children: ReactNode;
}

/** 그림과 이름으로 된 바로가기. round는 홈, square는 추천 카테고리에 쓴다. href 대신 pressed를 주면 화면을 옮기지 않고 고르는 버튼이 된다. */
export function Tile({
  name,
  shape = 'round',
  onClick,
  children,
  ...to
}: Props & ({ href: string } | { pressed: boolean })) {
  const inside = (
    <>
      <span>{children}</span>
      {name}
    </>
  );
  const look = { className: styles.tile, 'data-shape': shape, onClick };
  if ('href' in to)
    return (
      <Link href={to.href} {...look}>
        {inside}
      </Link>
    );
  return (
    <button type="button" aria-pressed={to.pressed} {...look}>
      {inside}
    </button>
  );
}
