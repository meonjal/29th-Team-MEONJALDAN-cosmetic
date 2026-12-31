'use client';

import { useState } from 'react';
import { Button, Popup } from '@/DS';
import { PERSONAL_COLORS, type PersonalColor } from '@/data/types';
import { josa } from '@/lib/feed';
import styles from './ToneHelp.module.css';

/** 립 색은 고르는 내용이라 토큰으로 두지 않는다 */
const LIPS: Record<
  PersonalColor,
  { name: string; color: string; note: string }
> = {
  '봄 웜': {
    name: '코랄',
    color: '#f7866c',
    note: '밝고 따뜻한 색이 잘 받아요',
  },
  '여름 쿨': {
    name: '로즈핑크',
    color: '#e487a6',
    note: '은은하고 시원한 색이 잘 받아요',
  },
  '가을 웜': {
    name: '벽돌',
    color: '#a34a36',
    note: '차분하고 따뜻한 색이 잘 받아요',
  },
  '겨울 쿨': {
    name: '체리',
    color: '#b3123f',
    note: '선명하고 시원한 색이 잘 받아요',
  },
};

/** 퍼스널컬러를 모를 때 잘 받는 립 색 하나로 가까운 톤을 고른다. 진단이 아니라 짐작이다. */
export function ToneHelp({
  onPick,
  onClose,
}: {
  onPick: (tone: PersonalColor) => void;
  onClose: () => void;
}) {
  const [tone, setTone] = useState<PersonalColor | null>(null);
  return (
    <Popup
      kind="sheet"
      title="어떤 립이 제일 잘 받아요?"
      description="가장 가까운 톤을 찾아드려요"
      onClose={onClose}
    >
      <div className={styles.lips}>
        {PERSONAL_COLORS.map((t) => (
          <button
            key={t}
            type="button"
            aria-label={`${t}, ${LIPS[t].name} 립`}
            aria-pressed={tone === t}
            onClick={() => setTone(t)}
          >
            <span style={{ background: LIPS[t].color }} />
            {LIPS[t].name}
          </button>
        ))}
      </div>
      <div className={styles.guide} aria-live="polite">
        <strong>
          {tone ? `${tone}에 가까워요` : '바르면 얼굴이 환해 보이는 색이에요'}
        </strong>
        <p>
          {tone
            ? LIPS[tone].note
            : '정확한 진단은 아니에요. 언제든 바꿀 수 있어요'}
        </p>
      </div>
      <Button
        variant="popup"
        size="md"
        disabled={!tone}
        onClick={() => tone && onPick(tone)}
      >
        {tone ? `${josa(tone, '으로', '로')} 고르기` : '고르기'}
      </Button>
    </Popup>
  );
}
