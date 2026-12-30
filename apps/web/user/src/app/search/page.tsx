import { Suspense } from 'react';
import { Screen } from '@/DS';
import { Search } from '@/features/search';

export default function SearchPage() {
  return (
    <Screen>
      <Suspense>
        <Search />
      </Suspense>
    </Screen>
  );
}
