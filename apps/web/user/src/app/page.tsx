import { AccountPanel } from '@/features/auth';
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ login?: string }>;
}) {
  const { login } = await searchParams;
  return (
    <main className="account">
      <h1>Cosmetic</h1>
      <AccountPanel login={login} />
    </main>
  );
}
