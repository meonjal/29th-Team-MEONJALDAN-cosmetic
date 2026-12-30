import type { Review } from './types';
import feed from './feed.json';
import more from './moreReviews.json';

// 화면 확인용 예시다. 실제 사용자의 후기도, 글쓴이의 사진도 아니므로 공개 전에 반드시 교체한다 (README 참고).

/** 홈과 검색에 나오는 리뷰 */
export const FEED = feed as unknown as Review[];

const byId = new Map(
  [...FEED, ...(more as unknown as Review[])].map((r) => [r.id, r]),
);

/** 제품이나 다른 리뷰에서만 이어지는 리뷰까지 찾는다 */
export const reviewOf = (id: string) => byId.get(id);
