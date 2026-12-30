'use client';

import { Button, Cards, EmptyState } from '@/DS';
import { ReviewGrid } from '@/components/cards';
import { reviewOf } from '@/data/reviews';
import { useMe, useReady } from '@/stores/me';

export function SavedList() {
  const me = useMe();
  const ready = useReady();
  const saved = me.savedIds.flatMap(
    (id) => reviewOf(id) ?? me.reviews.find((r) => r.id === id) ?? [],
  );

  if (!ready) return null;
  if (saved.length) return <ReviewGrid reviews={saved} />;
  return (
    <Cards>
      <EmptyState
        title="아직 저장한 조합이 없어요"
        description="마음에 드는 조합의 책갈피를 누르면 여기에 모여요"
      >
        <Button size="sm" href="/home">
          조합 둘러보기
        </Button>
      </EmptyState>
    </Cards>
  );
}
