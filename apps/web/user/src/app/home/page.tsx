import { Screen } from '@/DS';
import { TabBar } from '@/components/TabBar';
import { HomeFeed } from '@/features/review';

export default function HomePage() {
  return (
    <Screen glow="home">
      <HomeFeed />
      <TabBar current="home" />
    </Screen>
  );
}
