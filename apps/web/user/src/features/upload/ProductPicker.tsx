'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  Colors,
  Icon,
  List,
  ListItem,
  SearchField,
  TopBar,
} from '@/DS';
import { thumbOf } from '@/components/cards';
import { nameOf, PRODUCTS, productOf } from '@/data/products';
import type { ComboStep, Product } from '@/data/types';
import { findProducts, josa } from '@/lib/feed';
import { addSteps, useDraft } from '@/stores/draft';
import styles from './upload.module.css';

const RECENT = ['sunscreen', 'cushion', 'calming-serum'];
const WITH_TINT = ['crayon', 'lip-balm'];

export function ProductPicker() {
  const router = useRouter();
  const { steps } = useDraft();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ComboStep[]>([]);

  const last = steps.at(-1) && productOf(steps.at(-1)!);
  const pairOf = steps.some((s) => s.productId === 'tint')
    ? productOf('tint')
    : last;
  const pairs = pairOf?.slug === 'tint' ? WITH_TINT : (pairOf?.together ?? []);
  const fresh = (slugs: string[]) =>
    slugs
      .filter((s) => !steps.some((v) => v.productId === s))
      .map((s) => productOf(s));
  const together = fresh(pairs).filter((p) => !RECENT.includes(p.slug));
  const recent = fresh(RECENT);
  const found = findProducts(PRODUCTS, query);

  const items = (products: Product[]) => (
    <List>
      {products.map((p) => {
        const step = picked.find((s) => s.productId === p.slug);
        const toggle = () =>
          setPicked(
            step
              ? picked.filter((s) => s !== step)
              : [...picked, { productId: p.slug }],
          );
        return (
          <li key={p.slug}>
            <ListItem
              title={nameOf(p)}
              meta={[p.brand, ...(step?.color ? [step.color] : [])]}
              {...thumbOf(p)}
              onClick={toggle}
              pressed={!!step}
              trailing={
                <span className={styles.pick} data-on={step ? '' : undefined}>
                  <Icon name={step ? 'check' : 'plus-check'} />
                </span>
              }
            />
            {step && p.colors && (
              <div className={styles.colors}>
                <Colors
                  label={`${nameOf(p)} 색상`}
                  colors={p.colors}
                  value={step.color}
                  onChange={(color) =>
                    setPicked(
                      picked.map((s) => (s === step ? { ...s, color } : s)),
                    )
                  }
                />
              </div>
            )}
          </li>
        );
      })}
    </List>
  );

  return (
    <>
      <TopBar gap={16}>
        <BackLink href="/upload" />
        <SearchField
          iconFirst
          label="제품 검색"
          placeholder="제품이나 브랜드 이름"
          value={query}
          onChange={setQuery}
        />
      </TopBar>
      <Cards>
        {query.trim() ? (
          <>
            {found.length > 0 && (
              <Card icon="sparkle" title="제품" side={`${found.length}개`}>
                {items(found)}
              </Card>
            )}
            <Link href="/upload/product/new" className={styles.manual}>
              찾는 제품이 없어요
              <span>
                직접 추가
                <Icon name="chevron" box={16} />
              </span>
            </Link>
          </>
        ) : (
          <>
            {recent.length > 0 && (
              <Card icon="clock" title="최근에 바른 제품">
                {items(recent)}
              </Card>
            )}
            {pairOf && together.length > 0 && (
              <Card
                icon="sparkle"
                title={`${josa(pairOf.label, '이랑', '랑')} 같이 많이 써요`}
              >
                {items(together)}
              </Card>
            )}
          </>
        )}
      </Cards>
      {picked.length > 0 && (
        <Bottom enter>
          <Button
            size="md"
            onClick={() => {
              addSteps(picked);
              router.replace('/upload');
            }}
          >
            추가하기
          </Button>
        </Bottom>
      )}
    </>
  );
}
