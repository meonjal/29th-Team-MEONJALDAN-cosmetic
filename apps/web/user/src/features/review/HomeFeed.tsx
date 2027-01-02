'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Button,
  Cards,
  Chip,
  EmptyState,
  Icon,
  PhotoCard,
  Row,
  SectionTitle,
  Tile,
} from '@/DS';
import { photoOf, ReviewGrid, skinOf } from '@/components/cards';
import { SaveButton } from '@/components/SaveButton';
import { ToneHelp } from '@/components/ToneHelp';
import { FEED, REVIEWS } from '@/data/reviews';
import { PERSONAL_COLORS, type PersonalColor } from '@/data/types';
import {
  feedOf,
  findReviews,
  followingFeed,
  inTone,
  type FeedKind,
} from '@/lib/feed';
import { enterHome, leaveHome } from '@/lib/searchMorph';
import { updateMe, useMe } from '@/stores/me';
import { toast } from '@/stores/toast';
import { useMagnet } from './useMagnet';
import styles from './review.module.css';

type Kind = FeedKind | 'following';

const TABS: { kind: Kind; name: string; order: string }[] = [
  { kind: 'similar', name: '나와닮은', order: '닮은 사람부터' },
  { kind: 'latest', name: '최신', order: '최근에 올린 것부터' },
  { kind: 'ranking', name: '랭킹', order: '많이 저장한 것부터' },
  { kind: 'following', name: '팔로잉', order: '최근에 올린 것부터' },
];

const icon = (name: 'sun' | 'moon' | 'shield') => (
  <Icon name={name} scale={0.8} />
);
const picture = (name: string) => (
  <img
    className={styles.picture}
    src={`/photos/icon-quick-${name}.webp`}
    alt=""
    width={42}
    height={42}
  />
);

const SHORTCUTS = [
  { name: '화장 전', query: '화장 전', art: icon('sun') },
  { name: '자기 전', query: '자기 전', art: icon('moon') },
  { name: '세럼 조합', query: '세럼', art: picture('serum') },
  { name: '선크림 조합', query: '선크림', art: picture('sunscreen') },
  { name: '쿠션 조합', query: '쿠션', art: picture('cushion') },
  { name: '립 조합', query: '립', art: picture('lip') },
  { name: '트러블', query: '트러블', art: icon('shield') },
];

/** 리뷰를 보고 돌아왔을 때 보던 목록이 그대로 있게 기억한다. 새로고침하면 처음으로 돌아간다. */
const last: { kind: Kind; picked?: string; tone?: PersonalColor } = {
  kind: 'similar',
};
const remember = (next: Partial<typeof last>) => Object.assign(last, next);

/** 화면을 이만큼 내리면 핑크 배경이 다 사라진다. 큰 카드가 지나가는 동안 끝난다. */
const FADE = 200;

export function HomeFeed() {
  const me = useMe();
  const [kind, setKind] = useState(last.kind);
  const [picked, setPicked] = useState(last.picked);
  const [tone, setTone] = useState(last.tone);
  const [asking, setAsking] = useState(false);
  const head = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  useMagnet(list);

  const search = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => enterHome(search.current!), []);

  useEffect(() => {
    const screen = head.current!.parentElement!;
    const fade = () =>
      screen.style.setProperty(
        '--away',
        String(Math.min(1, Math.max(0, window.scrollY / FADE))),
      );
    fade();
    window.addEventListener('scroll', fade, { passive: true });
    return () => window.removeEventListener('scroll', fade);
  }, []);

  // 목록을 내려 보다가 바꾸면 새 목록의 처음부터 보여준다
  const restart = () => {
    const el = list.current!;
    if (
      el.getBoundingClientRect().top <
      parseFloat(getComputedStyle(el).scrollMarginTop)
    )
      el.scrollIntoView();
  };
  const sort = (next: Kind) => {
    setKind(next);
    remember({ kind: next });
    restart();
  };
  const pick = (name?: string) => {
    setPicked(name);
    remember({ picked: name });
    restart();
  };
  const pickTone = (next?: PersonalColor) => {
    setTone(next);
    remember({ tone: next });
    restart();
  };
  const clear = () => {
    pick();
    pickTone();
  };
  // 내가 쓴 리뷰는 닮은 사람 자리를 차지하지 않게 최신에만 넣는다
  const following = kind === 'following';
  const feed = following
    ? followingFeed(REVIEWS, me.following)
    : feedOf(kind === 'latest' ? [...me.reviews, ...FEED] : FEED, kind, me);
  // 바로가기나 톤을 고르면 위의 큰 카드에 나온 리뷰까지 모두에서 고르고, 보는 순서는 그대로 따른다
  const shortcut = SHORTCUTS.find((s) => s.name === picked);
  const found = inTone(
    shortcut ? findReviews(feed, shortcut.query) : feed,
    tone,
  );
  const more = shortcut || tone || following ? found : feed.slice(3);
  // 내 톤을 맨 앞에 둔다
  const mine = me.personalColor;
  const tones = mine
    ? [mine, ...PERSONAL_COLORS.filter((t) => t !== mine)]
    : PERSONAL_COLORS;
  const name = shortcut?.name.replace(' 조합', '');

  return (
    <>
      <div ref={head} className={styles.head}>
        <header className={styles.top}>
          <h1>
            <img
              src="/brand/logo-small.svg"
              alt="바름"
              width={88}
              height={32}
            />
          </h1>
          <Link
            ref={search}
            href="/search"
            aria-label="검색"
            onClick={(e) => leaveHome(e.currentTarget)}
          >
            <Icon name="search" box={24} />
          </Link>
          <Link href="/my" aria-label="내 정보">
            <Icon name="profile" box={24} />
          </Link>
        </header>
        <div className={styles.tabs} role="group" aria-label="보는 순서">
          {TABS.map((t) => (
            <button
              key={t.kind}
              type="button"
              aria-pressed={kind === t.kind}
              onClick={() => sort(t.kind)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      {!following && (
        <div className={styles.features}>
          <Row key={kind}>
            {feed.slice(0, 3).map((r, i) => (
              <PhotoCard
                key={r.id}
                size="large"
                href={`/reviews/${r.id}`}
                photo={photoOf(r)}
                eyebrow={r.period}
                title={r.headline}
                meta={skinOf(r)}
                rank={kind === 'ranking' ? i + 1 : undefined}
                action={<SaveButton id={r.id} title={r.headline} />}
              />
            ))}
          </Row>
        </div>
      )}
      <div
        role="group"
        className={styles.shortcuts}
        aria-label="조합 골라 보기"
      >
        <Row gap={4} start={20}>
          {SHORTCUTS.map((s) => (
            <Tile
              key={s.name}
              name={s.name}
              pressed={s.name === picked}
              onClick={() => pick(s.name === picked ? undefined : s.name)}
            >
              {s.art}
            </Tile>
          ))}
        </Row>
      </div>
      <section
        ref={list}
        className={styles.more}
        data-picked={shortcut || tone || following ? '' : undefined}
        aria-live="polite"
      >
        <SectionTitle
          large
          side={TABS.find((t) => t.kind === kind)!.order}
          action={
            (shortcut || tone) && (
              <button type="button" onClick={clear}>
                전체 보기
              </button>
            )
          }
        >
          {name
            ? `${name} 조합`
            : following
              ? '팔로우한 사람들'
              : tone
                ? `${tone} 조합`
                : '더 많은 조합'}
        </SectionTitle>
        <div role="group" aria-label="퍼스널컬러로 골라 보기">
          <Row gap={6} start={12}>
            {/* 내 톤을 안 적었어도 다른 톤은 그대로 고를 수 있다 */}
            {!mine && (
              <Chip
                on="page"
                label="내 톤 찾기"
                onClick={() => setAsking(true)}
              />
            )}
            {tones.map((t) => (
              <Chip
                key={t}
                on="page"
                label={t === mine ? `내 톤 · ${t}` : t}
                selected={t === tone}
                onClick={() => pickTone(t === tone ? undefined : t)}
              />
            ))}
          </Row>
        </div>
        {more.length ? (
          <ReviewGrid key={`${kind} ${picked} ${tone}`} reviews={more} />
        ) : (
          <Cards>
            {following && !me.following.length ? (
              <EmptyState
                title="아직 팔로우한 사람이 없어요"
                description="리뷰 아래 글쓴이를 팔로우하면 새 조합이 여기에 모여요"
              >
                <Button size="sm" onClick={() => sort('similar')}>
                  나와 닮은 사람 보기
                </Button>
              </EmptyState>
            ) : (
              <EmptyState
                title="여기에 맞는 조합이 아직 없어요"
                description="고른 것을 지우면 더 많은 조합이 보여요"
              >
                <Button size="sm" onClick={clear}>
                  전체 보기
                </Button>
              </EmptyState>
            )}
          </Cards>
        )}
      </section>
      {asking && (
        <ToneHelp
          onClose={() => setAsking(false)}
          onPick={(t) => {
            updateMe({ personalColor: t });
            pickTone(t);
            setAsking(false);
            toast('내 톤을 저장했어요. 내 정보에서 바꿀 수 있어요');
          }}
        />
      )}
    </>
  );
}
