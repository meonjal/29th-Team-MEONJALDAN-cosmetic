import { TabBar as Bar } from '@/DS';

/** DS의 메뉴에 바름의 화면을 연결한다 */
export const TabBar = ({ current }: { current: 'home' | 'saved' }) => (
  <Bar
    tabs={[
      { label: '홈', icon: 'home', href: '/home', current: current === 'home' },
      {
        label: '저장',
        icon: 'saved',
        href: '/saved',
        current: current === 'saved',
      },
    ]}
    addHref="/upload"
  />
);
