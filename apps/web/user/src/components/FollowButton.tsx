'use client';

import { toggleFollowing, useMe } from '@/stores/me';
import { toast } from '@/stores/toast';
import styles from './FollowButton.module.css';

/** 글쓴이 팔로우. 흰 카드 안의 줄 오른쪽 끝에 놓는다. */
export function FollowButton({ nickname }: { nickname: string }) {
  const on = useMe().following.includes(nickname);
  return (
    <button
      type="button"
      className={styles.follow}
      aria-pressed={on}
      aria-label={`${nickname} 팔로우`}
      onClick={() => {
        toggleFollowing(nickname);
        if (!on) toast('이제 홈의 팔로잉에서 볼 수 있어요');
      }}
    >
      {on ? '팔로잉' : '팔로우'}
    </button>
  );
}
