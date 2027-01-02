import Link from 'next/link';
import { Bottom, Icon, Screen } from '@/DS';
import styles from '@/features/signup/signup.module.css';

// 아직 실제 로그인은 연결하지 않았다. 백엔드는 지금 카카오와 Apple만 지원한다.
const PROVIDERS = [
  { id: 'google', name: 'Google' },
  { id: 'apple', name: 'Apple' },
  { id: 'kakao', name: '카카오' },
] as const;

export default function LoginPage() {
  return (
    <Screen glow="landing">
      <div className={styles.brand}>
        <h1>
          <img
            src="/brand/logo.svg"
            alt="바름 로그인"
            width={154.28}
            height={56.36}
          />
        </h1>
      </div>
      <Bottom>
        <div className={styles.logins}>
          {PROVIDERS.map((p) => (
            <Link
              key={p.id}
              href="/signup/nickname"
              className={`${styles.login} ${styles[p.id]}`}
            >
              <Icon name={p.id} box={20} />
              {p.name}로 계속하기
            </Link>
          ))}
          <p>계속하면 이용약관과 개인정보 처리방침에 동의하게 돼요</p>
        </div>
      </Bottom>
    </Screen>
  );
}
