import { ReviewDetail } from '@/features/review';

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ReviewDetail id={(await params).id} />;
}
