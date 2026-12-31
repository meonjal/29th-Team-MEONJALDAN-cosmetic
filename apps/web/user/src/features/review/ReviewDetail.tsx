'use client';

import { useEffect, useState } from 'react';
import {
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  EmptyState,
  Hero,
  Icon,
  List,
  ListItem,
  Photo,
  Screen,
  TopBar,
} from '@/DS';
import { FollowButton } from '@/components/FollowButton';
import { ComboItem, skinOf, Steps } from '@/components/cards';
import { Results } from '@/components/Results';
import { reviewOf } from '@/data/reviews';
import { addSeen, toggleSaved, useMe, useReady } from '@/stores/me';
import { toast } from '@/stores/toast';
import styles from './review.module.css';

export function ReviewDetail({ id }: { id: string }) {
  const me = useMe();
  const ready = useReady();
  const review = reviewOf(id) ?? me.reviews.find((r) => r.id === id);
  const found = !!review;
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (found) addSeen(id);
  }, [found, id]);

  // 내가 쓴 리뷰는 이 기기에서 읽은 다음에야 알 수 있다
  if (!review) {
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

  const mine = !reviewOf(id);
  const saved = me.savedIds.includes(id);
  const count = review.saves + (saved ? 1 : 0);
  const save = () => {
    setTouched(true);
    toggleSaved(id);
    toast(saved ? '저장을 취소했어요' : '이 조합을 저장했어요');
  };
  return (
    <Screen>
      <BackLink over href="/home" />
      <Hero
        kind="review"
        photo={review.hero}
        eyebrow={review.period}
        title={review.headline}
        meta={skinOf(review)}
      />
      <Cards>
        <Card icon="clock" title="6시간 뒤">
          <Results items={review.results} />
        </Card>
        {!!review.photos?.length && (
          <Card icon="camera" title="사진">
            <ul className={styles.photos}>
              {review.photos.map((p, i) => (
                <li key={i}>
                  <Photo photo={p} alt={`후기 사진 ${i + 1}`} />
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card
          icon={review.when === '자기 전' ? 'moon-line' : 'drop'}
          title={review.when ? `${review.when}에 바른 순서` : '바른 순서'}
        >
          <Steps steps={review.steps} />
        </Card>
        {review.comment && (
          <Card icon="comment" title="한마디">
            <ListItem
              title={review.comment}
              meta={[review.nickname, review.ago]}
              art={
                <img
                  src="/photos/icon-face.webp"
                  alt=""
                  width={30}
                  height={38}
                />
              }
            />
          </Card>
        )}
        <Card icon="profile-line" title="글쓴이">
          <ListItem
            title={review.nickname}
            meta={[
              review.skinType,
              ...(review.personalColor ? [review.personalColor] : []),
            ]}
            art={
              <img src="/photos/icon-face.webp" alt="" width={30} height={38} />
            }
            trailing={!mine && <FollowButton nickname={review.nickname} />}
          />
        </Card>
        {!!review.swaps?.length && (
          <Card icon="swap" title="하나만 바꾼 사람들">
            <List>
              {review.swaps.map((s) => (
                <li key={s.reviewId}>
                  <ComboItem
                    id={s.reviewId}
                    title={s.title}
                    photo={s.photo}
                    meta={[s.change, reviewOf(s.reviewId)!.period]}
                  />
                </li>
              ))}
            </List>
          </Card>
        )}
      </Cards>
      <Bottom>
        <Button size="md" href={`/reviews/${id}/follow`}>
          따라 바르기
        </Button>
        <button
          type="button"
          className={styles.save}
          data-touched={touched || undefined}
          aria-pressed={saved}
          onClick={save}
        >
          <Icon name={saved ? 'save-on' : 'save-button'} box={22} />
          <span key={count}>저장 {count}</span>
        </button>
      </Bottom>
    </Screen>
  );
}
