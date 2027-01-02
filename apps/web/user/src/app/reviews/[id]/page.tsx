import { ReviewDetail } from '@/features/review';

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ posted?: string }>;
}) {
  return (
    <ReviewDetail
      id={(await params).id}
      posted={!!(await searchParams).posted}
    />
  );
}
