'use client';

import { BackLink, Cards, Icon, List, ListItem, PageTitle, TopBar } from '@/DS';
import { photoOf, ProductItem, thumbOf } from '@/components/cards';
import { hasPage, productOf } from '@/data/products';
import type { Product, Review } from '@/data/types';
import { useMe } from '@/stores/me';
import styles from './my.module.css';

/** 내 리뷰에 나온 제품을 겹치지 않게 모은다 */
export const productsIn = (reviews: Review[]): Product[] => [
  ...new Map(
    reviews.flatMap((r) => r.steps.map(productOf)).map((p) => [p.slug, p]),
  ).values(),
];

export const ReviewRows = ({ reviews }: { reviews: Review[] }) => (
  <List>
    {reviews.map((r) => (
      <li key={r.id}>
        <ListItem
          title={r.title}
          meta={[
            ...r.steps.slice(0, 3).map((s) => productOf(s).label),
            r.period,
          ]}
          {...(photoOf(r)
            ? { photo: photoOf(r) }
            : thumbOf(productOf(r.steps[0])))}
          href={`/reviews/${r.id}`}
          trailing={<Icon name="chevron" box={16} />}
        />
      </li>
    ))}
  </List>
);

function Page({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <TopBar gap={16}>
        <BackLink href="/my" />
      </TopBar>
      <PageTitle>{title}</PageTitle>
      <div className={styles.page}>
        <Cards>
          <div className={styles.box}>{children}</div>
        </Cards>
      </div>
    </>
  );
}

export const AllReviews = () => (
  <Page title="내가 쓴 리뷰">
    <ReviewRows reviews={useMe().reviews} />
  </Page>
);

export const AllProducts = () => (
  <Page title="쓰고 있는 제품">
    <List>
      {productsIn(useMe().reviews).map((p) => (
        <li key={p.slug}>
          {hasPage(p.slug) ? (
            <ProductItem product={p} />
          ) : (
            <ListItem title={p.name} meta={[p.brand]} {...thumbOf(p)} />
          )}
        </li>
      ))}
    </List>
  </Page>
);
