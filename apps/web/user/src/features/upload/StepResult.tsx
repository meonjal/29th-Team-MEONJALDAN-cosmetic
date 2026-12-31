'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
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
import { productOf } from '@/data/products';
import type { Review } from '@/data/types';
import { headlineOf } from '@/lib/feed';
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
  const empty = ready && !steps.length;

  useEffect(() => {
    if (empty) router.replace('/upload');
  }, [empty, router]);

  const submit = () => {
    const products = steps.map(productOf);
    // 올린 사진이 없으면 바른 제품의 사진을 보여준다
    const shown = products.find((p) => p.hero ?? p.thumb);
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
      hero: photos[0] ?? shown?.hero ?? shown?.thumb,
      photo: photos[0] ?? shown?.thumb,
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
    router.replace('/my');
    // 화면을 옮긴 다음에 비워야 1단계로 튕기지 않는다
    setTimeout(clearDraft, 1000);
  };

  return (
    <>
      <TopBar gap={12}>
        <BackLink href="/upload" />
        <p>2 / 2</p>
      </TopBar>
      <PageTitle>써보니 어땠어요?</PageTitle>
      <Cards>
        <Card icon="clock" title="6시간 뒤">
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
        <Card icon="calendar" title="쓴 기간">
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
        <Card icon="repeat" title="또 이렇게 바를래요?">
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
          disabled={!results.length || !period || !steps.length}
          onClick={submit}
        >
          올리기
        </Button>
      </Bottom>
    </>
  );
}
