'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Bottom, Button, TextField } from '@/DS';
import { NICKNAME, NICKNAME_RULE } from '@/lib/nickname';
import { updateMe, useMe } from '@/stores/me';
import styles from './signup.module.css';

export function NicknameForm() {
  const router = useRouter();
  const saved = useMe().nickname;
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const value = draft ?? saved;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!NICKNAME.test(value)) return setFailed(true);
    updateMe({ nickname: value });
    router.push('/signup/skin');
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <TextField
          label="닉네임"
          value={value}
          onChange={setDraft}
          placeholder="닉네임을 입력해주세요"
          error={failed && !NICKNAME.test(value) ? NICKNAME_RULE : undefined}
          autoComplete="nickname"
          enterKeyHint="next"
        />
      </div>
      <Bottom>
        <Button type="submit" disabled={!value}>
          다음
        </Button>
      </Bottom>
    </form>
  );
}
