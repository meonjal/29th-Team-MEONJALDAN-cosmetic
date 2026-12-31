'use client';

import Link from 'next/link';
import {
  BackLink,
  Button,
  Card,
  Cards,
  EmptyThumb,
  FadeRight,
  Icon,
  Meta,
  Photo,
  TopBar,
} from '@/DS';
import { hasPage } from '@/data/products';
import { useMe, useReady } from '@/stores/me';
import { toast } from '@/stores/toast';
import { productsIn, ReviewRows } from './MyLists';
import styles from './my.module.css';

export function MyHome() {
  const me = useMe();
  const ready = useReady();
  const products = productsIn(me.reviews);

  return (
    <>
      <TopBar gap={16}>
        <BackLink href="/home" />
      </TopBar>
      {ready && (
        <div className={styles.page}>
          <Cards>
            <header className={styles.profile}>
              <img src="/brand/character.svg" alt="" width={76} height={84} />
              <div>
                <h1>{me.nickname || '이름 없음'}</h1>
                <Meta
                  items={
                    me.skinType
                      ? [
                          me.skinType,
                          ...(me.personalColor ? [me.personalColor] : []),
                          ...me.concerns,
                        ]
                      : ['피부타입을 골라주세요']
                  }
                />
              </div>
              <Button href="/my/edit" variant="surface" size="xs">
                고치기
              </Button>
            </header>
            {me.reviews.length ? (
              <Card
                icon="comment"
                title="내가 쓴 리뷰"
                side={`${me.reviews.length}개`}
                href="/my/reviews"
              >
                <ReviewRows reviews={me.reviews.slice(0, 2)} />
              </Card>
            ) : (
              <Card icon="comment" title="내가 쓴 리뷰">
                <p className={styles.ask}>같이 써본 제품이 있나요?</p>
                <Button href="/upload" size="sm">
                  리뷰 올리기
                </Button>
              </Card>
            )}
            {products.length ? (
              <Card
                icon="drop"
                title="쓰고 있는 제품"
                side={`${products.length}개`}
                href="/my/products"
              >
                <FadeRight gap={8}>
                  {products.map((p) => {
                    const inside = (
                      <>
                        <span>
                          {p.thumb ? (
                            <Photo photo={p.thumb} />
                          ) : (
                            p.art && (
                              <img src={p.art} alt="" width={50} height={50} />
                            )
                          )}
                        </span>
                        {p.nick}
                      </>
                    );
                    return hasPage(p.slug) ? (
                      <Link
                        key={p.slug}
                        href={`/products/${p.slug}`}
                        className={styles.product}
                      >
                        {inside}
                      </Link>
                    ) : (
                      <div key={p.slug} className={styles.product}>
                        {inside}
                      </div>
                    );
                  })}
                </FadeRight>
              </Card>
            ) : (
              <Card icon="drop" title="쓰고 있는 제품">
                <div className={styles.none}>
                  <EmptyThumb icon="plus-muted" />
                  리뷰를 올리면 여기에 모여요
                </div>
              </Card>
            )}
            {me.following.length > 0 && (
              <Card
                icon="profile-line"
                title="팔로우하는 사람"
                side={`${me.following.length}명`}
                href="/my/following"
              >
                <p className={styles.names}>{me.following.join(', ')}</p>
              </Card>
            )}
            <ul className={styles.settings}>
              {['알림', '문의하기', '약관과 개인정보'].map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => toast(`${name} 화면은 준비 중이에요`)}
                  >
                    {name}
                    <Icon name="chevron" box={16} />
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/" className={styles.logout}>
              로그아웃
            </Link>
          </Cards>
        </div>
      )}
    </>
  );
}
