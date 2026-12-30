import { PageTitle, Screen } from '@/DS';
import { TabBar } from '@/components/TabBar';
import { SavedList } from '@/features/review';
import styles from '@/features/review/review.module.css';

export default function SavedPage() {
  return (
    <Screen>
      <div className={styles.title}>
        <PageTitle>저장한 조합</PageTitle>
      </div>
      <SavedList />
      <TabBar current="saved" />
    </Screen>
  );
}
