'use client';

import { useState } from 'react';
import { BackLink, Card, Cards, Colors, Hero, List, Screen } from '@/DS';
import { ComboItem, photoOf, ProductItem, skinOf } from '@/components/cards';
import { Results } from '@/components/Results';
import { productOf } from '@/data/products';
import { FEED, reviewOf } from '@/data/reviews';
import { AFTER, josa, using } from '@/lib/feed';
import styles from './product.module.css';

export function ProductDetail({ slug }: { slug: string }) {
  const product = productOf(slug);
  const [colorName, setColorName] = useState<string>();
  const color = product.colors?.find((c) => c.name === colorName);

  // 색상을 고르면 그 색을 바른 사람의 이야기만 남는다
  const { after6h, combos } = color ?? {
    after6h: product.after6h,
    combos:
      product.combos ??
      using(FEED, slug).map((r) => ({
        reviewId: r.id,
        title: r.title,
        photo: photoOf(r)!,
      })),
  };
  const count = color ? (color.reviewCount ?? 0) : product.reviewCount;

  return (
    <Screen>
      <BackLink over href="/home" />
      <Hero
        kind="product"
        photo={color?.hero ?? product.hero}
        art={product.art}
        eyebrow={product.brand}
        title={product.name}
        meta={[
          ...product.meta,
          ...(color ? [color.name] : []),
          `리뷰 ${count}개`,
        ]}
        cover={!!color?.hero}
      />
      <div className={styles.cards}>
        <Cards>
          {product.colors && (
            <Card icon="drop" title="색상">
              <Colors
                label="색상"
                colors={product.colors}
                value={colorName}
                onChange={setColorName}
              />
            </Card>
          )}
          {after6h && (
            <Card icon="clock" title={AFTER}>
              <Results items={after6h} />
            </Card>
          )}
          <Card
            icon="sparkle"
            title={`${color ? josa(color.name, '이', '가') : '이 제품이'} 들어간 조합`}
            side={combos?.length ? '닮은 사람부터' : undefined}
          >
            {combos?.length ? (
              <List>
                {combos.map((c) => {
                  const review = reviewOf(c.reviewId)!;
                  return (
                    <li key={c.reviewId}>
                      <ComboItem
                        id={c.reviewId}
                        title={c.title}
                        photo={c.photo}
                        meta={[...skinOf(review), review.period]}
                      />
                    </li>
                  );
                })}
              </List>
            ) : (
              <p className={styles.none}>아직 올라온 조합이 없어요</p>
            )}
          </Card>
          {product.together && (
            <Card icon="plus-line" title="같이 많이 써요">
              <List>
                {product.together.map((s) => (
                  <li key={s}>
                    <ProductItem product={productOf(s)} />
                  </li>
                ))}
              </List>
            </Card>
          )}
        </Cards>
      </div>
    </Screen>
  );
}
