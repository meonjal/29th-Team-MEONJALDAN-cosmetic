'use client';

import { useState } from 'react';
import { Button, Meta, Popup } from '@/DS';
import { SKIN_TYPES, type SkinType } from '@/data/types';
import { josa } from '@/lib/feed';
import styles from './SkinHelp.module.css';

const GUIDE: Record<
  SkinType,
  { face: string; note: string; points: string[] }
> = {
  지성: {
    face: 'oily',
    note: '얼굴 전체가 금방 번들거려요',
    points: ['전체 번들', '모공 눈에 띔'],
  },
  건성: {
    face: 'dry',
    note: '세안하면 바로 당기고 푸석해요',
    points: ['전체 건조', '각질 있음'],
  },
  수부지: {
    face: 'combo-dry',
    note: '겉은 번들거리는데 속은 당겨요',
    points: ['T존 번들', '볼 건조'],
  },
  복합성: {
    face: 'combo',
    note: '이마와 코만 번들거려요',
    points: ['T존 번들', '볼 편안'],
  },
  중성: {
    face: 'normal',
    note: '번들거림도 당김도 거의 없어요',
    points: ['번들 없음', '당김 없음'],
  },
};

/** 피부타입을 모를 때 다섯 얼굴을 나란히 비교해 고른다 */
export function SkinHelp({
  onPick,
  onClose,
}: {
  onPick: (type: SkinType) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<SkinType | null>(null);
  return (
    <Popup
      kind="sheet"
      title="어떤 얼굴과 비슷해요?"
      description="세안하고 30분 뒤"
      onClose={onClose}
    >
      <div className={styles.faces}>
        {SKIN_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            <span>
              <img
                src={`/face/type/${GUIDE[t].face}.webp`}
                alt=""
                width={42}
                height={52}
              />
            </span>
            {t}
          </button>
        ))}
      </div>
      {/* 안내를 모두 같은 자리에 겹쳐 두어, 무엇을 골라도 팝업 크기가 그대로다 */}
      <div className={styles.guide} aria-hidden="true">
        <p data-on={!type || undefined}>비슷한 얼굴을 눌러보세요</p>
        {SKIN_TYPES.map((t) => (
          <div key={t} data-on={type === t || undefined}>
            <strong>{GUIDE[t].note}</strong>
            <Meta items={GUIDE[t].points} tone="dark" />
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {type
          ? `${GUIDE[type].note}. ${GUIDE[type].points.join(', ')}`
          : '비슷한 얼굴을 눌러보세요'}
      </p>
      <Button
        variant="popup"
        size="md"
        disabled={!type}
        onClick={() => type && onPick(type)}
      >
        {type ? `${josa(type, '으로', '로')} 고르기` : '고르기'}
      </Button>
    </Popup>
  );
}
