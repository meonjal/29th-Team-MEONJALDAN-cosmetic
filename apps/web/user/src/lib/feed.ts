import { nameOf, productOf } from '../data/products';
import type {
  Concern,
  PersonalColor,
  Product,
  Review,
  SkinType,
} from '../data/types';

export type FeedKind = 'similar' | 'latest' | 'ranking';
export interface SkinProfile {
  skinType: SkinType | null;
  concerns: Concern[];
}

/** 피부타입이 같으면 2점, 겹치는 고민마다 1점 */
export const similarity = (me: SkinProfile, r: Review) =>
  (me.skinType === r.skinType ? 2 : 0) +
  (r.concerns ?? []).filter((c) => me.concerns.includes(c)).length;

/** 최신순 목록을 받아 순서만 바꾼다. 닮지 않은 사람도 빼지 않는다. */
export function feedOf(latest: Review[], kind: FeedKind, me: SkinProfile) {
  if (kind === 'latest') return latest;
  const score =
    kind === 'ranking'
      ? (r: Review) => r.saves
      : (r: Review) => similarity(me, r);
  return [...latest].sort((a, b) => score(b) - score(a));
}

const UNIT: Record<string, number> = { 분: 1, 시간: 60, 일: 1440 };
/** "3시간 전"을 분으로 바꾼다 */
const minutesAgo = (ago: string) => {
  if (ago === '어제') return UNIT.일;
  const [, n, unit] = /^(\d+)(분|시간|일) 전$/.exec(ago) ?? [];
  return n ? Number(n) * UNIT[unit] : 0;
};

/** 팔로우한 사람들의 리뷰를 최신순으로 */
export const followingFeed = (reviews: Review[], following: string[]) =>
  reviews
    .filter((r) => following.includes(r.nickname))
    .sort((a, b) => minutesAgo(a.ago) - minutesAgo(b.ago));

/** 톤을 적지 않은 사람은 어느 톤에도 넣지 않는다 */
export const inTone = (reviews: Review[], tone?: PersonalColor) =>
  tone ? reviews.filter((r) => r.personalColor === tone) : reviews;

export const using = (reviews: Review[], slug: string) =>
  reviews.filter((r) => r.steps.some((s) => s.productId === slug));

const has = (text: string, word: string) =>
  text.replace(/\s/g, '').includes(word);

/** 제품 이름, 브랜드, 분류에서 찾는다 */
export function findProducts(products: Product[], query: string) {
  const word = query.replace(/\s/g, '');
  return word
    ? products.filter((p) =>
        [p.name, p.brand, p.category, p.label].some((t) => has(t, word)),
      )
    : [];
}

/** 찾는 제품이 들어갔거나, 피부와 바른 때가 맞는 리뷰 */
export function findReviews(reviews: Review[], query: string) {
  const word = query.replace(/\s/g, '');
  if (!word) return [];
  return reviews.filter(
    (r) =>
      [r.skinType, r.when ?? '', ...(r.concerns ?? [])].some((t) =>
        has(t, word),
      ) || findProducts(r.steps.map(productOf), query).length > 0,
  );
}

/** 받침이 있으면 앞의 조사를, 없으면 뒤의 조사를 붙인다. "으로/로"는 ㄹ 받침도 "로"가 된다. */
export function josa(word: string, withFinal: string, without: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : 0;
  return (
    word +
    (final && !(withFinal === '으로' && final === 8) ? withFinal : without)
  );
}

/** 내가 쓴 리뷰의 제목: 앞의 두 제품과 첫 번째 결과로 만든다 */
/** 바른 직후가 아니라 얼마나 가는지를 묻는 말. 꼭 맞춰야 할 것처럼 보이지 않게 시간은 적지 않는다. */
export const AFTER = '시간이 지나니';

export function headlineOf(products: Product[], result: string) {
  const [a, b] = products.map((p) => p.label || nameOf(p));
  return `${b ? `${a} 다음에 ${b}` : a},\n${result}`;
}
