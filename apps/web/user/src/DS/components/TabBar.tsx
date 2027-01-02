'use client';

import Link from 'next/link';
import { Icon, type IconName } from './Icon';
import styles from './TabBar.module.css';

export interface Tab {
  label: string;
  icon: IconName;
  href: string;
  current?: boolean;
}

/** 화면 아래 메뉴와 올리기 버튼. Screen의 마지막에 놓는다. */
export function TabBar({ tabs, addHref }: { tabs: Tab[]; addHref: string }) {
  return (
    <div className={styles.dock}>
      <nav className={styles.tabbar} aria-label="메뉴">
        {tabs.map(({ label, icon, href, current }) => (
          <Link
            key={label}
            href={href}
            className={styles.tab}
            aria-current={current ? 'page' : undefined}
          >
            <Icon name={icon} />
            {label}
          </Link>
        ))}
      </nav>
      <Link href={addHref} className={styles.add} aria-label="리뷰 올리기">
        <Icon name="plus" />
      </Link>
    </div>
  );
}
