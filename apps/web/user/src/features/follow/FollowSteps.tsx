'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  BackLink,
  Bottom,
  Button,
  Cards,
  EmptyState,
  Icon,
  Meta,
  Photo,
  Popup,
  Screen,
  TopBar,
} from '@/DS';
import { thumbOf } from '@/components/cards';
import { nameOf, productOf } from '@/data/products';
import { reviewOf } from '@/data/reviews';
import type { ComboStep, Review } from '@/data/types';
import { clock, guideOf, stepsToReview } from '@/lib/follow';
import { clearDraft, updateDraft, useDraft } from '@/stores/draft';
import { toggleSaved, useMe, useReady } from '@/stores/me';
import styles from './follow.module.css';

interface Progress {
  id: string;
  /** 지금 바르는 순서. 끝나면 steps.length가 된다. */
  at: number;
  /** 기다림이 끝나는 시각. 화면을 껐다 켜도 남은 시간이 맞는다. */
  until?: number;
  skipped: number[];
}

/** 기다리는 동안 다른 화면을 보고 와도 이어서 한다. 새로고침하면 처음으로 돌아간다. */
let last: Progress | undefined;

export function FollowSteps({ id }: { id: string }) {
  const me = useMe();
  const ready = useReady();
  const review = reviewOf(id) ?? me.reviews.find((r) => r.id === id);
  if (review) return <Follow key={id} review={review} />;
  return (
    <Screen>
      <TopBar gap={16}>
        <BackLink href="/home" />
      </TopBar>
      {ready && (
        <Cards>
          <EmptyState
            title="리뷰를 찾을 수 없어요"
            description="지워졌거나 주소가 바뀌었어요"
          />
        </Cards>
      )}
    </Screen>
  );
}

function Follow({ review: { id, steps } }: { review: Review }) {
  const [progress, setProgress] = useState<Progress>(() =>
    last?.id === id ? last : { id, at: 0, skipped: [] },
  );
  const { at, until, skipped } = progress;
  const countdown = useCountdown(until);
  const move = (next: Partial<Progress>) =>
    setProgress((last = { ...progress, ...next }));

  const step = steps[at];
  if (!step)
    return (
      <Finish
        id={id}
        steps={stepsToReview(steps, skipped)}
        onLeave={() => (last = undefined)}
      />
    );

  const guide = guideOf(step);
  const left = Math.min(countdown, guide.wait);
  const waiting = until !== undefined && left > 0;
  const waited = until !== undefined && left === 0;
  const next = () =>
    move({
      at: at + 1,
      until: undefined,
      skipped: waiting ? [...skipped, at] : skipped,
    });
  const product = productOf(step);
  const after = steps[at + 1];

  return (
    <Screen>
      <TopBar gap={0}>
        {at > 0 ? (
          <button
            type="button"
            className={styles.back}
            aria-label="앞 순서로"
            onClick={() =>
              move({
                at: at - 1,
                until: undefined,
                skipped: skipped.filter((s) => s !== at - 1),
              })
            }
          >
            <Icon name="back" box={20} />
          </button>
        ) : (
          <BackLink href={`/reviews/${id}`} />
        )}
        <p>
          {at + 1} / {steps.length}
        </p>
      </TopBar>
      <div key={at} className={styles.step}>
        <div
          className={styles.disc}
          style={
            {
              '--level': until === undefined ? 0 : 1 - left / guide.wait,
            } as React.CSSProperties
          }
        >
          {until !== undefined && (
            <div className={styles.water} aria-hidden="true" />
          )}
          <Thumb step={step} />
        </div>
        <div className={styles.words}>
          <h1>{nameOf(product)}</h1>
          <Meta
            items={[product.brand, step.color].filter((v) => !!v) as string[]}
          />
        </div>
        {waiting ? (
          <p
            className={styles.time}
            role="timer"
            aria-label={`${clock(left)} 남았어요`}
          >
            {clock(left)}
          </p>
        ) : (
          <p
            key={waited ? 'waited' : 'how'}
            className={styles.how}
            aria-live="polite"
          >
            {waited ? '이제 다음으로 넘어가도 돼요' : guide.how}
          </p>
        )}
      </div>
      <p className={styles.after}>
        {after ? (
          <>
            다음은 <strong>{nameOf(productOf(after))}</strong>
          </>
        ) : (
          '마지막 순서예요'
        )}
      </p>
      <Bottom>
        {guide.wait > 0 && until === undefined ? (
          <Button
            onClick={() => move({ until: Date.now() + guide.wait * 1000 })}
          >
            {guide.done}
          </Button>
        ) : waiting ? (
          <Button variant="surface" onClick={next}>
            그만 기다리고 넘어가기
          </Button>
        ) : (
          <Button onClick={next}>
            {waited ? (after ? '다음' : '다 발랐어요') : guide.done}
          </Button>
        )}
      </Bottom>
    </Screen>
  );
}

function Thumb({ step }: { step: ComboStep }) {
  const { photo, art } = {
    photo: undefined,
    art: undefined,
    ...thumbOf(productOf(step)),
  };
  return (
    <span className={styles.thumb}>
      {photo ? <Photo photo={photo} /> : art}
    </span>
  );
}

/** 다 바른 다음. 같은 제품이 채워진 리뷰 쓰기로 이어진다. */
function Finish({
  id,
  steps,
  onLeave,
}: {
  id: string;
  steps: ComboStep[];
  onLeave: () => void;
}) {
  const router = useRouter();
  const draft = useDraft();
  const saved = useMe().savedIds.includes(id);
  const [asking, setAsking] = useState(false);

  const leave = (href: string) => {
    onLeave();
    router.replace(href);
  };
  const write = () => {
    clearDraft();
    updateDraft({ steps });
    leave('/upload');
  };
  const writing =
    draft.steps.length > 0 || draft.photos.length > 0 || draft.comment !== '';

  return (
    <Screen glow="landing">
      <div className={styles.finish}>
        <ul>
          {steps.map((s, i) => (
            <li key={i}>
              <Thumb step={s} />
            </li>
          ))}
        </ul>
        <h1>다 발랐어요!</h1>
        <p>
          시간이 지나고 어땠는지 남겨 주세요.
          <br />
          바른 제품은 미리 채워 둘게요
        </p>
      </div>
      <Bottom>
        <div className={styles.choices}>
          <Button onClick={() => (writing ? setAsking(true) : write())}>
            리뷰 남기기
          </Button>
          <Button
            variant="surface"
            onClick={() => {
              if (!saved) toggleSaved(id);
              leave('/saved');
            }}
          >
            저장해 두고 나중에
          </Button>
        </div>
      </Bottom>
      {asking && (
        <Popup
          title="쓰던 리뷰가 있어요"
          description="새로 쓰면 쓰던 내용은 지워져요"
          onClose={() => setAsking(false)}
        >
          <div className={styles.asking}>
            <Button variant="popup" size="md" onClick={() => leave('/upload')}>
              이어서 쓰기
            </Button>
            <Button variant="popup-sub" size="md" onClick={write}>
              새로 쓰기
            </Button>
          </div>
        </Popup>
      )}
    </Screen>
  );
}

/** 끝나는 시각까지 남은 초. 기다리는 동안에는 화면이 꺼지지 않게 한다. */
function useCountdown(until?: number) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until === undefined) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= until) stop();
    };
    const timer = setInterval(tick, 250);
    tick();

    let lock: WakeLockSentinel | undefined;
    let over = false;
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      // 지원하지 않거나 배터리가 적으면 화면이 꺼질 수 있지만, 남은 시간은 그대로 맞는다
      navigator.wakeLock?.request('screen').then(
        (l) => {
          if (over) l.release();
          else lock = l;
        },
        () => undefined,
      );
    };
    wake();
    document.addEventListener('visibilitychange', wake);
    function stop() {
      over = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      lock?.release();
    }
    return stop;
  }, [until]);

  return until === undefined ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}
