import { FollowSteps } from '@/features/follow';

export default async function FollowPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <FollowSteps id={(await params).id} />;
}
