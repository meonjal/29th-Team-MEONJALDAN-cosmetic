import { followingFeed } from '../lib/feed';
import { REVIEWS } from './reviews';

/** 리뷰를 쓴 사람. 피부는 가장 최근 리뷰에 적은 것을 보여준다. API를 연결하면 회원 정보로 바꾼다. */
export function personOf(name: string) {
  const reviews = followingFeed(REVIEWS, [name]);
  if (!reviews.length) return;
  const tone = reviews.find((r) => r.personalColor)?.personalColor;
  return {
    name,
    reviews,
    tone,
    skin: [
      reviews[0].skinType,
      ...(tone ? [tone] : []),
      ...(reviews[0].concerns ?? []),
    ],
  };
}

export const personPath = (name: string) =>
  `/people/${encodeURIComponent(name)}`;
