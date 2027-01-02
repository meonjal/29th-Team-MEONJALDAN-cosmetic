'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type PointerEvent } from 'react';
import {
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  Icon,
  PhotoInput,
  Popup,
} from '@/DS';
import { SkinPicker } from '@/components/SkinPicker';
import { TonePicker } from '@/components/TonePicker';
import { NICKNAME, NICKNAME_RULE } from '@/lib/nickname';
import { shrink } from '@/lib/photo';
import { updateMe, useMe, useReady, type Me } from '@/stores/me';
import { toast } from '@/stores/toast';
import styles from './my.module.css';

type Profile = Pick<
  Me,
  'nickname' | 'skinType' | 'concerns' | 'personalColor' | 'cover'
>;

export const EditProfile = () => (useReady() ? <Form /> : null);

function Form() {
  const router = useRouter();
  const me = useMe();
  const [saved] = useState<Profile>(() => ({
    nickname: me.nickname,
    skinType: me.skinType,
    concerns: me.concerns,
    personalColor: me.personalColor,
    cover: me.cover,
  }));
  const [draft, setDraft] = useState(saved);
  // 새 사진은 위치를 정해야 배경이 된다
  const [placing, setPlacing] = useState<Profile['cover']>(null);
  const [menu, setMenu] = useState(false);
  const edit = (patch: Partial<Profile>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const pick = async ([file]: File[]) => {
    setMenu(false);
    try {
      setPlacing({ src: await shrink(file), y: 50 });
    } catch {
      toast('열 수 없는 사진이에요. 다른 사진을 골라주세요');
    }
  };

  const sorted = (p: Profile) =>
    JSON.stringify([
      p.nickname,
      p.skinType,
      [...p.concerns].sort(),
      p.personalColor,
      p.cover,
    ]);
  const changed = sorted(draft) !== sorted(saved);
  const badName = !NICKNAME.test(draft.nickname);
  const cover = placing ?? draft.cover;

  return (
    <>
      <CoverPhoto
        cover={cover}
        onMove={placing ? (y) => setPlacing({ ...placing, y }) : undefined}
      />
      <BackLink over href="/my" />
      <div className={styles.button}>
        {placing ? (
          <p>끌어서 위치를 맞춰주세요</p>
        ) : draft.cover ? (
          <button type="button" data-photo onClick={() => setMenu(true)}>
            <Icon name="camera-button" />
            바꾸기
          </button>
        ) : (
          <label>
            <Icon name="camera-button" />
            올리기
            <PhotoInput label="배경 사진 올리기" onPick={pick} />
          </label>
        )}
      </div>
      <div className={styles.sheet} inert={!!placing}>
        <Cards loose>
          <Card icon="sparkle-small" title="이름">
            <div className={styles.name}>
              <input
                aria-label="이름"
                value={draft.nickname}
                onChange={(e) => edit({ nickname: e.target.value })}
                aria-invalid={badName}
                aria-describedby="name-rule"
              />
              {draft.nickname && (
                <button
                  type="button"
                  aria-label="이름 지우기"
                  onClick={() => edit({ nickname: '' })}
                >
                  <Icon name="close-input" box={20} />
                </button>
              )}
            </div>
            <p id="name-rule" className={styles.rule} role="alert">
              {changed && badName ? NICKNAME_RULE : ''}
            </p>
          </Card>
          <SkinPicker value={draft} onChange={edit} />
          <TonePicker
            value={draft.personalColor}
            onChange={(personalColor) => edit({ personalColor })}
          />
        </Cards>
      </div>
      <Bottom>
        {placing ? (
          <Button
            onClick={() => {
              edit({ cover: placing });
              setPlacing(null);
            }}
          >
            이 위치로 하기
          </Button>
        ) : (
          <Button
            disabled={!changed || badName || !draft.skinType}
            onClick={() => {
              updateMe(draft);
              toast('프로필을 저장했어요');
              router.push('/my');
            }}
          >
            저장하기
          </Button>
        )}
      </Bottom>
      {menu && (
        <Popup
          kind="menu"
          title="배경 사진 바꾸기"
          onClose={() => setMenu(false)}
        >
          <label>
            <Icon name="camera-white" />
            다른 사진 고르기
            <PhotoInput label="다른 사진 고르기" onPick={pick} />
          </label>
          <button
            type="button"
            onClick={() => {
              edit({ cover: null });
              setMenu(false);
            }}
          >
            <Icon name="drop-white" />
            기본 프로필로
          </button>
        </Popup>
      )}
    </>
  );
}

/** onMove가 있으면 위아래로 끌거나 화살표 키로 보여줄 곳을 정한다 */
function CoverPhoto({
  cover,
  onMove,
}: {
  cover: Profile['cover'];
  onMove?: (y: number) => void;
}) {
  const start = useRef<{ at: number; y: number } | null>(null);
  if (!cover)
    return (
      <div className={styles.cover}>
        <img src="/brand/cover.svg" alt="" width={375} height={260} />
      </div>
    );

  const clamp = (y: number) => Math.round(Math.min(100, Math.max(0, y)));
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current || !onMove) return;
    // 사진은 폭만큼의 정사각형이라, 배경보다 큰 만큼만 움직인다
    const { width, height } = e.currentTarget.getBoundingClientRect();
    onMove(
      clamp(
        start.current.y -
          ((e.clientY - start.current.at) / Math.max(1, width - height)) * 100,
      ),
    );
  };

  return (
    <div
      className={styles.cover}
      data-photo
      data-moving={onMove ? '' : undefined}
      {...(onMove && {
        role: 'slider',
        tabIndex: 0,
        'aria-label': '사진 위치',
        'aria-orientation': 'vertical',
        'aria-valuenow': cover.y,
        onPointerDown: (e) => {
          start.current = { at: e.clientY, y: cover.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        },
        onPointerMove: move,
        onPointerUp: () => (start.current = null),
        onPointerCancel: () => (start.current = null),
        onKeyDown: (e) => {
          const step = { ArrowUp: -5, ArrowDown: 5 }[e.key];
          if (!step) return;
          e.preventDefault();
          onMove(clamp(cover.y + step));
        },
      })}
    >
      <img
        src={cover.src}
        alt=""
        draggable={false}
        style={{ top: `${cover.y}%`, translate: `0 ${-cover.y}%` }}
      />
    </div>
  );
}
