'use client';

import { useState } from 'react';
import { Icon } from '@/DS';
import { toggleSaved, useMe } from '@/stores/me';
import { flyToSaved } from './flyToSaved';
import styles from './SaveButton.module.css';

/** 조합 저장. row는 목록 오른쪽에, photo는 사진 위에 놓는다. */
export function SaveButton({
  id,
  title,
  on = 'photo',
}: {
  id: string;
  title: string;
  on?: 'photo' | 'row';
}) {
  const saved = useMe().savedIds.includes(id);
  // 이미 저장된 채로 열렸을 때는 움직이지 않는다
  const [touched, setTouched] = useState(false);
  return (
    <button
      type="button"
      className={styles.save}
      data-on={on}
      data-touched={touched || undefined}
      aria-pressed={saved}
      aria-label={`${title} 저장`}
      onClick={(e) => {
        setTouched(true);
        if (!saved) flyToSaved(e.currentTarget);
        toggleSaved(id);
      }}
    >
      {on === 'photo' ? (
        <Icon name={saved ? 'save-on' : 'save'} box={22} />
      ) : (
        <Icon
          name={saved ? 'save-on' : 'save-row'}
          box={18}
          scale={saved ? 0.82 : 1}
        />
      )}
    </button>
  );
}
