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
  PhotoViewer,
  Screen,
  TopBar,
} from '@/DS';
import { FollowButton } from '@/components/FollowButton';
import { ComboItem, skinOf, Steps } from '@/components/cards';
import { Results } from '@/components/Results';
import { personOf, personPath } from '@/data/people';
import { reviewOf } from '@/data/reviews';
import { AFTER } from '@/lib/feed';
import { addSeen, toggleSaved, useMe, useReady } from '@/stores/me';
import { toast } from '@/stores/toast';
import styles from './review.module.css';

/** posted는 방금 올린 내 리뷰다. 뒤로 가면 빈 쓰기 화면 대신 내 화면으로 간다. */
export function ReviewDetail({
  id,
  posted = false,
}: {
  id: string;
  posted?: boolean;
}) {
  const me = useMe();
  const ready = useReady();
  const review = reviewOf(id) ?? me.reviews.find((r) => r.id === id);
  const found = !!review;
  const [touched, setTouched] = useState(false);
  /** 크게 보고 있는 사진의 번호 */
  const [viewing, setViewing] = useState<number | null>(null);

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
  const wrote = mine
    ? me.reviews.length
    : personOf(review.nickname)!.reviews.length;
  const author = mine ? '/my' : personPath(review.nickname);
  const saved = me.savedIds.includes(id);
  const count = review.saves + (saved ? 1 : 0);
  const save = () => {
    setTouched(true);
    toggleSaved(id);
    toast(saved ? '저장을 취소했어요' : '이 조합을 저장했어요');
  };
  return (
    <Screen>
      <BackLink
        over
        {...(posted ? { href: '/my', direct: true } : { href: '/home' })}
      />
      <Hero
        kind="review"
        photo={review.hero}
        eyebrow={review.period}
        title={review.headline}
        meta={skinOf(review)}
      />
      <Cards>
        <Card icon="clock" title={AFTER}>
          <Results items={review.results} />
        </Card>
        {!!review.photos?.length && (
          <Card icon="camera" title="사진">
            <ul className={styles.photos}>
              {review.photos.map((p, i) => (
                <li key={i}>
                  <button
                    type="button"
                    aria-label={`후기 사진 ${i + 1} 크게 보기`}
                    onClick={() => setViewing(i)}
                  >
                    <Photo photo={p} />
                  </button>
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
        <Card
          icon="profile-line"
          title="글쓴이"
          side={`리뷰 ${wrote}개`}
          href={author}
        >
          <ListItem
            title={review.nickname}
            meta={[
              review.skinType,
              ...(review.personalColor ? [review.personalColor] : []),
            ]}
            art={
              <img src="/photos/icon-face.webp" alt="" width={30} height={38} />
            }
            href={author}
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
      {viewing !== null && (
        <PhotoViewer
          photos={review.photos!}
          start={viewing}
          label="후기 사진"
          onClose={() => setViewing(null)}
        />
      )}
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
