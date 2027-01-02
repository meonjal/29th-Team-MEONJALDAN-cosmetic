'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import {
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  Chip,
  Chips,
  PageTitle,
  TopBar,
} from '@/DS';
import { setPosted } from '@/components/PostedBack';
import { productOf } from '@/data/products';
import type { Review } from '@/data/types';
import { AFTER, headlineOf } from '@/lib/feed';
import {
  clearDraft,
  updateDraft,
  useDraft,
  useDraftReady,
} from '@/stores/draft';
import { addReview, useMe } from '@/stores/me';
import { toast } from '@/stores/toast';
import styles from './upload.module.css';

const RESULTS = [
  '안 번져요',
  '촉촉해요',
  '오래가요',
  '지워져요',
  '건조해요',
  '끈적여요',
];
const PERIODS = ['처음', '1주째', '3주째', '한 달째', '더 오래'];
const AGAIN = ['네, 또 할래요', '고민돼요', '아니요'];

export function StepResult() {
  const router = useRouter();
  const me = useMe();
  const draft = useDraft();
  const ready = useDraftReady();
  const { photos, steps, results, period, again, comment } = draft;
  const missing = ready && (!photos.length || !steps.length);
  const sent = useRef(false);

  useEffect(() => {
    if (missing && !sent.current) router.replace('/upload');
  }, [missing, router]);
  // 올린 다음 이 화면을 떠날 때 비운다. 먼저 비우면 고른 것이 사라져 보이고 1단계로 튕긴다.
  useEffect(
    () => () => {
      if (sent.current) clearDraft();
    },
    [],
  );

  const submit = () => {
    if (sent.current) return;
    sent.current = true;
    const products = steps.map(productOf);
    const review: Review = {
      id: `my-${Date.now()}`,
      headline: headlineOf(products, results[0]),
      title: results[0],
      nickname: me.nickname || '나',
      skinType: me.skinType ?? '중성',
      concerns: me.concerns,
      personalColor: me.personalColor ?? undefined,
      period: period!,
      ago: '내가 쓴 리뷰',
      hero: photos[0],
      photo: photos[0],
      photos,
      results: again === AGAIN[0] ? [...results, '또 할래요'] : results,
      steps: steps.map((s, i) =>
        i > 0 && !s.color && !s.note ? { ...s, note: '바로 이어서' } : s,
      ),
      comment: comment.trim() || undefined,
      saves: 0,
    };
    addReview(review);
    toast('리뷰를 올렸어요');
    setPosted(true);
    router.replace(`/reviews/${review.id}?posted=1`);
  };

  return (
    <>
      <TopBar gap={12}>
        <BackLink href="/upload" />
        <p>2 / 2</p>
      </TopBar>
      <PageTitle>써보니 어땠어요?</PageTitle>
      <Cards>
        <Card icon="clock" title={`${AFTER} 어땠어요?`} required>
          <Chips tone="review">
            {RESULTS.map((r) => (
              <Chip
                key={r}
                tone="review"
                label={r}
                selected={results.includes(r)}
                onClick={() =>
                  updateDraft({
                    results: results.includes(r)
                      ? results.filter((v) => v !== r)
                      : [...results, r],
                  })
                }
              />
            ))}
          </Chips>
        </Card>
        <Card icon="calendar" title="쓴 기간" required>
          <Chips tone="review">
            {PERIODS.map((p) => (
              <Chip
                key={p}
                tone="review"
                label={p}
                selected={period === p}
                onClick={() => updateDraft({ period: p })}
              />
            ))}
          </Chips>
        </Card>
        <Card icon="repeat" title="또 이렇게 바를래요?" side="안 골라도 돼요">
          <Chips tone="review">
            {AGAIN.map((a) => (
              <Chip
                key={a}
                tone="review"
                label={a}
                selected={again === a}
                onClick={() => updateDraft({ again: a })}
              />
            ))}
          </Chips>
        </Card>
        <Card icon="comment" title="한마디" side="안 써도 돼요">
          <textarea
            className={styles.comment}
            aria-label="한마디"
            rows={1}
            maxLength={60}
            placeholder="다음 사람에게 알려주고 싶은 것"
            value={comment}
            onChange={(e) =>
              updateDraft({ comment: e.target.value.replace(/\n/g, ' ') })
            }
          />
        </Card>
      </Cards>
      <Bottom>
        <Button
          size="md"
          disabled={!results.length || !period || missing}
          onClick={submit}
        >
          올리기
        </Button>
      </Bottom>
    </>
  );
}
