'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from './Icon';
import styles from './Screen.module.css';

/** 이 탭에서 처음 연 화면이 아니면 바로 앞 화면이 앱 안에 있다 */
const openedHere = () => {
  const [first] = performance.getEntriesByType('navigation');
  return first?.name.split('#')[0] === location.href.split('#')[0];
};

/** 바로 앞 화면으로 간다. 링크로 바로 들어왔으면 href로 간다. over는 큰 사진 위에 떠 있게 하고, direct는 앞 화면과 상관없이 href로 간다. */
export function BackLink({
  href,
  over = false,
  direct = false,
}: {
  href: string;
  over?: boolean;
  direct?: boolean;
}) {
  const router = useRouter();
  return (
    <Link
      href={href}
      className={styles.back}
      data-over={over || undefined}
      aria-label="뒤로"
      replace={direct}
      onClick={(e) => {
        if (direct || e.metaKey || e.ctrlKey || e.shiftKey || openedHere())
          return;
        e.preventDefault();
        router.back();
      }}
    >
      <Icon name="back" box={20} />
    </Link>
  );
}
