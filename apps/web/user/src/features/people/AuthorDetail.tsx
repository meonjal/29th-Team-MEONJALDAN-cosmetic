'use client';

import {
  BackLink,
  Cards,
  EmptyState,
  Meta,
  Screen,
  SectionTitle,
  TopBar,
} from '@/DS';
import { ReviewGrid } from '@/components/cards';
import { FollowButton } from '@/components/FollowButton';
import { personOf } from '@/data/people';
import styles from './people.module.css';

/** 팔로우하기 전에 이 사람의 피부와 다른 리뷰를 살펴보는 화면 */
export function AuthorDetail({ name }: { name: string }) {
  const person = personOf(name);
  return (
    <Screen>
      <TopBar gap={16}>
        <BackLink href="/home" />
      </TopBar>
      {person ? (
        <>
          <header className={styles.profile}>
            <span>
              <img src="/photos/icon-face.webp" alt="" width={44} height={56} />
            </span>
            <div>
              <h1>{person.name}</h1>
              <Meta items={person.skin} />
            </div>
            <FollowButton nickname={person.name} on="page" />
          </header>
          <section className={styles.reviews}>
            <SectionTitle large action={`${person.reviews.length}개`}>
              올린 리뷰
            </SectionTitle>
            <ReviewGrid reviews={person.reviews} />
          </section>
        </>
      ) : (
        <Cards>
          <EmptyState
            title="찾을 수 없는 사람이에요"
            description="이름이 바뀌었거나 떠난 사람이에요"
          />
        </Cards>
      )}
    </Screen>
  );
}
