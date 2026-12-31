import { AuthorDetail } from '@/features/people';

export default async function PersonPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  return <AuthorDetail name={decodeURIComponent((await params).name)} />;
}
