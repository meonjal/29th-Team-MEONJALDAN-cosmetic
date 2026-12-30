import type { ComboStep, Product } from './types';
import products from './products.json';

// 화면 확인용 예시다. 리뷰 수와 결과는 실제 집계가 아니다.
export const PRODUCTS = products as unknown as Product[];

const bySlug = new Map(PRODUCTS.map((p) => [p.slug, p]));

export function productOf(step: ComboStep | string): Product {
  const slug = typeof step === 'string' ? step : step.productId;
  const product =
    (typeof step === 'string' ? undefined : step.product) ?? bySlug.get(slug);
  if (!product) throw new Error(`없는 제품입니다: ${slug}`);
  return product;
}

/** 직접 적은 제품은 제품 화면이 없다 */
export const hasPage = (slug: string) => bySlug.has(slug);

/** 목록에 적는 이름 */
export const nameOf = (p: Product) => p.short ?? p.name.replace('\n', ' ');

/** 검색 첫 화면의 추천 카테고리 */
export const CATEGORIES = [
  { name: '토너', image: '/photos/icon-toner.webp' },
  { name: '세럼', image: '/photos/icon-serum.webp' },
  { name: '크림', image: '/photos/icon-cream.webp' },
  { name: '선크림', image: '/photos/icon-sunscreen.webp' },
  { name: '쿠션', image: '/photos/icon-cushion.webp' },
  { name: '립', image: '/photos/icon-lip.webp' },
];
