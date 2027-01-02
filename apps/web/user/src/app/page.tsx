import { Bottom, Button, Screen } from '@/DS';
import { AccountPanel } from '@/features/auth';
import styles from '@/features/signup/signup.module.css';

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ login?: string }>;
}) {
  // 카카오 로그인을 마치지 못했거나 가입 동의가 필요하면 백엔드가 /?login= 으로 돌려보낸다
  const { login } = await searchParams;
  if (login)
    return (
      <main className="account">
        <h1>바름</h1>
        <AccountPanel login={login} />
      </main>
    );
  return (
    <Screen glow="landing">
      <div className={`${styles.brand} ${styles.intro}`}>
        <h1>
          <img src="/brand/logo.svg" alt="바름" width={154.28} height={56.36} />
        </h1>
        <p>
          <strong>바르기 전에, 바름</strong>
          <span>먼저 발라본 사람들의 후기부터 봐요</span>
        </p>
      </div>
      <Bottom>
        <Button href="/login">시작하기</Button>
      </Bottom>
    </Screen>
  );
}
