import { reviewOf } from '@/data/reviews';
import type { Draft } from '@/stores/draft';
import type { Me } from '@/stores/me';

/** 누를 곳은 화면에 보이는 글자로 찾는다. 글자가 없거나 겹치면 css로 찾는다. */
export type Target = string | { css: string; nth?: number };

export type Step =
  | { tap: Target }
  | { type: string; into: string }
  /** public에 있는 사진을 사진 넣기 칸에 넣는다 */
  | { photo: string; into: string }
  | { scroll: number }
  | { wait: number }
  /** 기다리는 화면의 시계를 이만큼(초) 빨리 감는다 */
  | { forward: number }
  /** 시계를 한 번에 옮긴다 */
  | { skip: number };

/** 바로 열어 볼 수 있는 상태 하나 */
export interface Scene {
  name: string;
  path: string;
  /** 없으면 처음 온 사람으로 연다 */
  me?: Partial<Me>;
  draft?: Partial<Draft>;
  /** 주소만으로 갈 수 없는 상태까지 대신 누른다. 마지막 하나만 눈앞에서 일어난다. */
  steps?: Step[];
}

/** 핵심 시나리오. 세부 상태와, 처음부터 끝까지 알아서 누르는 자동 시연이 있다. */
export interface Scenario {
  name: string;
  scenes: Scene[];
  auto: Omit<Scene, 'name' | 'draft'> & { steps: Step[] };
}

const ME: Partial<Me> = {
  nickname: '바름이',
  skinType: '건성',
  concerns: ['트러블'],
};
const TONED: Partial<Me> = { ...ME, personalColor: '봄 웜' };
const FAN: Partial<Me> = {
  ...TONED,
  following: ['볼빨간건성', '볼터치장인', '립덕후'],
};
const WRITER: Partial<Me> = {
  ...ME,
  reviews: [
    {
      ...reviewOf('cushion-stay')!,
      id: 'my-demo',
      nickname: '바름이',
      skinType: '건성',
      concerns: ['트러블'],
      ago: '내가 쓴 리뷰',
      saves: 0,
    },
  ],
};
const PHOTOS = ['/photos/pad-model-closeup.webp', '/photos/lip-memo.jpg'];
// 사진이 없으면 2단계로 갈 수 없다
const PRODUCTS: Partial<Draft> = {
  photos: PHOTOS.map((src) => ({ src })),
  steps: [
    { productId: 'cream-skin' },
    { productId: 'tint', color: '딸기우유' },
  ],
};
const DONE: Partial<Draft> = {
  ...PRODUCTS,
  results: ['촉촉해요', '오래가요'],
  period: '3주째',
  again: '네, 또 할래요',
  comment: '얇게 두 번이면 충분해요',
};
const FOLLOW = '/reviews/cushion-stay/follow';
const SAVE: Target = {
  css: 'button[aria-pressed="false"]:has(img[src*="save-button"])',
};

export const HOME: Scene = { name: '홈', path: '/home', me: ME };

export const SCENARIOS: Scenario[] = [
  {
    name: '처음 시작하기',
    scenes: [
      { name: '첫 화면', path: '/' },
      { name: '로그인', path: '/login' },
      { name: '닉네임 정하기', path: '/signup/nickname' },
      { name: '내 피부 고르기', path: '/signup/skin' },
      {
        name: '피부타입을 모를 때',
        path: '/signup/skin',
        steps: [{ tap: '잘 모르겠어요' }],
      },
    ],
    auto: {
      path: '/',
      steps: [
        { wait: 1200 },
        { tap: '시작하기' },
        { tap: '카카오로 계속하기' },
        { type: '바름이', into: '닉네임' },
        { tap: '다음' },
        { tap: '건성' },
        { tap: '트러블' },
        { tap: '다음' },
        { wait: 1600 },
      ],
    },
  },
  {
    name: '닮은 리뷰 보고 저장하기',
    scenes: [
      {
        name: '화장 전 조합만 보기',
        path: '/home',
        me: ME,
        steps: [{ tap: '화장 전' }],
      },
      {
        name: '랭킹으로 보기',
        path: '/home',
        me: ME,
        steps: [{ tap: '랭킹' }],
      },
      { name: '리뷰 자세히', path: '/reviews/pad-skin-blusher', me: ME },
      {
        name: '사진 크게 보기',
        path: '/reviews/pad-skin-blusher',
        me: ME,
        steps: [{ tap: '후기 사진 1 크게 보기' }],
      },
      {
        name: '저장했을 때',
        path: '/reviews/pad-skin-blusher',
        me: ME,
        steps: [{ tap: SAVE }],
      },
      {
        name: '저장한 조합',
        path: '/saved',
        me: {
          ...ME,
          savedIds: ['pad-skin-blusher', 'cushion-stay', 'cream-skin-twice'],
        },
      },
      { name: '저장한 게 없을 때', path: '/saved', me: ME },
    ],
    auto: {
      path: '/home',
      me: ME,
      steps: [
        { wait: 1000 },
        { tap: { css: 'a[href="/reviews/pad-skin-blusher"]' } },
        { wait: 600 },
        { tap: '후기 사진 1 크게 보기' },
        { wait: 700 },
        { tap: '후기 사진 2' },
        { wait: 900 },
        { tap: '닫기' },
        { wait: 500 },
        { tap: SAVE },
        { wait: 1200 },
        { tap: '뒤로' },
        { tap: { css: 'nav a[href="/saved"]' } },
        { wait: 1000 },
      ],
    },
  },
  {
    name: '내 톤으로 보고 팔로우하기',
    scenes: [
      {
        name: '내 톤만 보기',
        path: '/home',
        me: TONED,
        steps: [{ tap: '내 톤 · 봄 웜' }],
      },
      {
        name: '내 톤을 모를 때',
        path: '/home',
        me: ME,
        steps: [{ tap: '내 톤 찾기' }],
      },
      {
        name: '글쓴이의 다른 리뷰',
        path: `/people/${encodeURIComponent('볼터치장인')}`,
        me: TONED,
      },
      {
        name: '팔로우했을 때',
        path: '/reviews/pad-skin-blusher',
        me: TONED,
        steps: [{ tap: '볼빨간건성 팔로우' }],
      },
      {
        name: '팔로잉만 보기',
        path: '/home',
        me: FAN,
        steps: [{ tap: '팔로잉' }],
      },
      {
        name: '팔로우한 사람이 없을 때',
        path: '/home',
        me: TONED,
        steps: [{ tap: '팔로잉' }],
      },
      { name: '팔로우하는 사람', path: '/my/following', me: FAN },
    ],
    auto: {
      path: '/home',
      me: ME,
      steps: [
        { wait: 1000 },
        { tap: '내 톤 찾기' },
        { wait: 500 },
        { tap: '봄 웜, 코랄 립' },
        { tap: '봄 웜으로 고르기' },
        { wait: 1200 },
        { tap: { css: 'section a[href^="/reviews/"]' } },
        { wait: 800 },
        { tap: { css: 'main a[href^="/people/"]' } },
        { wait: 1200 },
        { tap: { css: 'button[aria-label$="팔로우"]' } },
        { wait: 1200 },
        { tap: '뒤로' },
        { wait: 500 },
        { tap: '뒤로' },
        { tap: '팔로잉' },
        { wait: 1600 },
      ],
    },
  },
  {
    name: '따라 바르기',
    scenes: [
      { name: '첫 순서', path: FOLLOW, me: ME },
      {
        name: '기다리는 중',
        path: FOLLOW,
        me: ME,
        steps: [{ tap: '발랐어요' }, { skip: 28 }],
      },
      {
        name: '다 기다렸을 때',
        path: FOLLOW,
        me: ME,
        steps: [{ tap: '발랐어요' }, { skip: 60 }],
      },
      {
        name: '다 발랐을 때',
        path: FOLLOW,
        me: ME,
        steps: [
          { tap: '발랐어요' },
          { tap: '그만 기다리고 넘어가기' },
          { tap: '발랐어요' },
        ],
      },
      {
        name: '쓰던 리뷰가 있을 때',
        path: FOLLOW,
        me: ME,
        draft: PRODUCTS,
        steps: [
          { tap: '발랐어요' },
          { tap: '그만 기다리고 넘어가기' },
          { tap: '발랐어요' },
          { tap: '리뷰 남기기' },
        ],
      },
    ],
    auto: {
      path: '/reviews/cushion-stay',
      me: ME,
      steps: [
        { wait: 1000 },
        { tap: '따라 바르기' },
        { wait: 700 },
        { tap: '발랐어요' },
        { forward: 60 },
        { tap: '다음' },
        { wait: 700 },
        { tap: '발랐어요' },
        { wait: 1400 },
        { tap: '리뷰 남기기' },
        { wait: 1000 },
      ],
    },
  },
  {
    name: '리뷰 올리기',
    scenes: [
      { name: '바른 순서 적기', path: '/upload', me: ME, draft: PRODUCTS },
      {
        name: '사진을 X로 지울 때',
        path: '/upload',
        me: ME,
        draft: PRODUCTS,
        steps: [{ tap: '사진 2 지우기' }],
      },
      { name: '제품 고르기', path: '/upload/product', me: ME, draft: PRODUCTS },
      { name: '목록에 없는 제품 추가', path: '/upload/product/new', me: ME },
      {
        name: '써보니 어땠는지 고르기',
        path: '/upload?step=2',
        me: ME,
        draft: DONE,
      },
      {
        name: '올린 리뷰 바로 보기',
        path: '/upload?step=2',
        me: ME,
        draft: DONE,
        steps: [{ tap: '올리기' }],
      },
    ],
    auto: {
      path: '/home',
      me: ME,
      steps: [
        { wait: 1000 },
        { tap: { css: 'a[href="/upload"]' } },
        { photo: PHOTOS[0], into: '사진 넣기' },
        { photo: PHOTOS[1], into: '사진 넣기' },
        { wait: 500 },
        { tap: '사진 2 지우기' },
        { wait: 400 },
        { tap: '제품 추가' },
        { tap: { css: 'main li button[aria-pressed="false"]' } },
        {
          tap: {
            css: 'main li button[aria-pressed="false"]:not([role="group"] *)',
          },
        },
        { tap: '추가하기' },
        { wait: 500 },
        { tap: '다음' },
        { tap: '촉촉해요' },
        { tap: '오래가요' },
        { tap: '3주째' },
        { tap: '네, 또 할래요' },
        { type: '얇게 두 번이면 충분해요', into: '한마디' },
        { tap: '올리기' },
        { wait: 1400 },
        { scroll: 420 },
        { wait: 1200 },
      ],
    },
  },
  {
    name: '제품 찾고 색 고르기',
    scenes: [
      { name: '검색 첫 화면', path: '/search', me: ME },
      { name: '검색 결과', path: '/search?q=틴트', me: ME },
      { name: '결과가 없을 때', path: '/search?q=마스카라', me: ME },
      { name: '제품 자세히', path: '/products/tint', me: ME },
      {
        name: '색을 골랐을 때',
        path: '/products/tint',
        me: ME,
        steps: [{ tap: { css: '[role="group"] button', nth: 2 } }],
      },
    ],
    auto: {
      path: '/home',
      me: ME,
      steps: [
        { wait: 1000 },
        { tap: { css: 'a[href="/search"]' } },
        { wait: 600 },
        { type: '틴트', into: '리뷰 검색' },
        { wait: 700 },
        { tap: { css: 'a[href="/products/tint"]' } },
        { wait: 800 },
        { tap: { css: '[role="group"] button', nth: 1 } },
        { wait: 900 },
        { tap: { css: '[role="group"] button', nth: 2 } },
        { wait: 1200 },
      ],
    },
  },
  {
    name: '내 정보',
    scenes: [
      { name: '리뷰를 썼을 때', path: '/my', me: WRITER },
      { name: '아직 리뷰가 없을 때', path: '/my', me: ME },
      { name: '프로필 고치기', path: '/my/edit', me: ME },
      {
        name: '배경 사진 바꾸기',
        path: '/my/edit',
        me: { ...ME, cover: { src: '/photos/cream-skin-blue.webp', y: 50 } },
        steps: [{ tap: '바꾸기' }],
      },
    ],
    auto: {
      path: '/my',
      me: ME,
      steps: [
        { wait: 900 },
        { tap: '고치기' },
        { type: '촉촉바름', into: '이름' },
        { tap: '수부지' },
        { tap: '저장하기' },
        { wait: 1600 },
      ],
    },
  },
];
