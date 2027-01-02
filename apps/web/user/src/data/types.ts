import type { PhotoSource } from '../DS/components/Photo';

export const SKIN_TYPES = ['지성', '건성', '수부지', '복합성', '중성'] as const;
export type SkinType = (typeof SKIN_TYPES)[number];

export const CONCERNS = ['민감성', '아토피', '트러블', '홍조', '각질'] as const;
export type Concern = (typeof CONCERNS)[number];

export const PERSONAL_COLORS = [
  '봄 웜',
  '여름 쿨',
  '가을 웜',
  '겨울 쿨',
] as const;
export type PersonalColor = (typeof PERSONAL_COLORS)[number];

/** 시간이 지나서 어땠는지와 그렇게 말한 사람 수 */
export type Result = [text: string, count: number];

/** 제품 화면에 보이는 조합 한 줄. 사진은 그 제품이 잘 보이는 것으로 따로 고른다. */
export interface ComboRow {
  reviewId: string;
  title: string;
  photo: PhotoSource;
}

export interface ProductColor {
  name: string;
  swatch: PhotoSource;
  hero?: PhotoSource;
  after6h?: Result[];
  reviewCount?: number;
  combos?: ComboRow[];
}

export interface Product {
  slug: string;
  brand: string;
  name: string;
  /** 이름이 길 때 목록에 적는 이름 */
  short?: string;
  /** 쓰고 있는 제품에 적는 이름 */
  nick: string;
  /** 틴트, 패드처럼 가장 짧은 이름 */
  label: string;
  category: string;
  meta: string[];
  reviewCount: number;
  /** 목록에 쓰는 사진. 없으면 art 그림을 쓴다. */
  thumb?: PhotoSource;
  art?: string;
  hero?: PhotoSource;
  after6h?: Result[];
  colors?: ProductColor[];
  combos?: ComboRow[];
  /** 같이 많이 쓰는 제품의 slug */
  together?: string[];
}

/** 바른 순서대로 놓인 제품 하나 */
export interface ComboStep {
  productId: string;
  /** 목록에 없어서 직접 적은 제품이면 그 내용 */
  product?: Product;
  color?: string;
  /** "1분 기다렸어요"처럼 바르고 나서 한 일 */
  note?: string;
}

export interface Review {
  id: string;
  /** 줄바꿈까지 정한 큰 제목 */
  headline: string;
  /** 목록에 적는 한마디 결과 */
  title: string;
  /** 작은 카드에 적는 제목. 없으면 headline을 쓴다. */
  card?: string;
  nickname: string;
  skinType: SkinType;
  concerns?: Concern[];
  /** 글쓴이가 적었을 때만 있다 */
  personalColor?: PersonalColor;
  period: string;
  ago: string;
  hero?: PhotoSource;
  /** 카드에 쓰는 사진. 없으면 hero를 쓴다. */
  photo?: PhotoSource;
  photos?: PhotoSource[];
  results: string[];
  when?: '화장 전' | '자기 전';
  steps: ComboStep[];
  comment?: string;
  /** 제품 하나만 바꿔 바른 사람들 */
  swaps?: (ComboRow & { change: string })[];
  saves: number;
}
