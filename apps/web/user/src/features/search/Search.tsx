'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  BackLink,
  Cards,
  EmptyState,
  Keyword,
  List,
  Row,
  SearchField,
  SectionTitle,
  Tile,
  TopBar,
} from '@/DS';
import { ProductItem, ReviewCard, ReviewGrid } from '@/components/cards';
import { CATEGORIES, PRODUCTS } from '@/data/products';
import { FEED, reviewOf } from '@/data/reviews';
import { findProducts, findReviews, josa } from '@/lib/feed';
import { enterSearch, leaveSearch } from '@/lib/searchMorph';
import { addKeyword, updateMe, useMe } from '@/stores/me';
import styles from './search.module.css';

export function Search() {
  const router = useRouter();
  const fromUrl = useSearchParams().get('q') ?? '';
  const [query, setQuery] = useState(fromUrl);

  // 홈의 검색 버튼이 검색칸으로 늘어나고, 돌아갈 때는 다시 줄어든다
  const form = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const field = form.current!.querySelector('input')!.parentElement!;
    enterSearch(field);
    return () => leaveSearch(field);
  }, []);

  // 뒤로 왔을 때 결과가 그대로 있도록 주소에도 남긴다
  const search = (word: string) => {
    setQuery(word);
    router.replace(
      word.trim() ? `/search?q=${encodeURIComponent(word.trim())}` : '/search',
      { scroll: false },
    );
  };

  return (
    <>
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) addKeyword(query.trim());
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <TopBar gap={24}>
          <BackLink href="/home" />
          <SearchField
            label="리뷰 검색"
            placeholder="쓰고 있는 제품으로 리뷰 찾기"
            value={query}
            onChange={search}
          />
        </TopBar>
      </form>
      {query.trim() ? (
        <Found query={query.trim()} />
      ) : (
        <Start onSearch={search} />
      )}
    </>
  );
}

function Start({ onSearch }: { onSearch: (word: string) => void }) {
  const me = useMe();
  const seen = me.seenIds.flatMap(
    (id) => reviewOf(id) ?? me.reviews.find((r) => r.id === id) ?? [],
  );
  const go = (word: string) => {
    addKeyword(word);
    onSearch(word);
  };

  return (
    <div className={styles.start}>
      {me.keywords.length > 0 && (
        <section>
          <SectionTitle
            action={
              <button type="button" onClick={() => updateMe({ keywords: [] })}>
                전체 지우기
              </button>
            }
          >
            최근 검색어
          </SectionTitle>
          <Row gap={8} start={20}>
            {me.keywords.map((k) => (
              <Keyword
                key={k}
                label={k}
                onClick={() => go(k)}
                onRemove={() =>
                  updateMe({ keywords: me.keywords.filter((v) => v !== k) })
                }
              />
            ))}
          </Row>
        </section>
      )}
      <section>
        <SectionTitle>추천 카테고리</SectionTitle>
        <Row start={20}>
          {CATEGORIES.map((c) => (
            <Tile
              key={c.name}
              shape="square"
              name={c.name}
              href={`/search?q=${encodeURIComponent(c.name)}`}
              onClick={() => go(c.name)}
            >
              <img src={c.image} alt="" width={46} height={46} />
            </Tile>
          ))}
        </Row>
      </section>
      {seen.length > 0 && (
        <section>
          <SectionTitle>최근 본 조합</SectionTitle>
          <Row gap={8}>
            {seen.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </Row>
        </section>
      )}
    </div>
  );
}

function Found({ query }: { query: string }) {
  const products = findProducts(PRODUCTS, query);
  const reviews = findReviews(FEED, query);

  if (!products.length && !reviews.length) {
    return (
      <Cards>
        <EmptyState
          title={`"${query}"에 맞는 리뷰가 없어요`}
          description="제품이나 브랜드 이름을 짧게 적어보세요"
        />
      </Cards>
    );
  }
  return (
    <div className={styles.found} aria-live="polite">
      {products.length > 0 && (
        <section>
          <SectionTitle action={`${products.length}개`}>제품</SectionTitle>
          <div className={styles.products}>
            <List plain>
              {products.map((p) => (
                <li key={p.slug}>
                  <ProductItem small product={p} />
                </li>
              ))}
            </List>
          </div>
        </section>
      )}
      {reviews.length > 0 && (
        <section>
          <SectionTitle>
            {products.length
              ? `${josa(query, '이', '가')} 들어간 조합`
              : `${query} 조합`}
          </SectionTitle>
          <ReviewGrid reviews={reviews} />
        </section>
      )}
    </div>
  );
}
