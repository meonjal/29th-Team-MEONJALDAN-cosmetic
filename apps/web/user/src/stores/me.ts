import type { Concern, PersonalColor, Review, SkinType } from '@/data/types';
import { createStore } from './store';

/** 내가 올린 배경 사진. y는 위에서부터 몇 %를 보여줄지다. */
export interface Cover {
  src: string;
  y: number;
}

export interface Me {
  nickname: string;
  skinType: SkinType | null;
  concerns: Concern[];
  /** 몰라도 앱을 다 쓸 수 있어서 비워 둘 수 있다 */
  personalColor: PersonalColor | null;
  cover: Cover | null;
  savedIds: string[];
  /** 팔로우한 사람의 별명. API를 연결하면 회원 id로 바꾼다. */
  following: string[];
  reviews: Review[];
  /** 최근 검색어. 새것이 앞에 온다. */
  keywords: string[];
  /** 최근 본 조합의 id */
  seenIds: string[];
}

const store = createStore<Me>('barm.me', {
  nickname: '',
  skinType: null,
  concerns: [],
  personalColor: null,
  cover: null,
  savedIds: [],
  following: [],
  reviews: [],
  keywords: ['선크림', '커버 쿠션', '진정 패드', '트러블'],
  seenIds: ['pad-cushion', 'gloss-on-tint', 'gloss-last'],
});

export const useMe = store.use;
export const useReady = store.useReady;
export const updateMe = store.update;

export function toggleSaved(id: string) {
  const { savedIds } = store.read();
  updateMe({
    savedIds: savedIds.includes(id)
      ? savedIds.filter((v) => v !== id)
      : [id, ...savedIds],
  });
}

export function toggleFollowing(nickname: string) {
  const { following } = store.read();
  updateMe({
    following: following.includes(nickname)
      ? following.filter((v) => v !== nickname)
      : [nickname, ...following],
  });
}

const recent = (list: string[], item: string) =>
  [item, ...list.filter((v) => v !== item)].slice(0, 10);

export const addKeyword = (word: string) =>
  updateMe({ keywords: recent(store.read().keywords, word) });
export const addSeen = (id: string) =>
  updateMe({ seenIds: recent(store.read().seenIds, id) });
export const addReview = (review: Review) =>
  updateMe({ reviews: [review, ...store.read().reviews] });
