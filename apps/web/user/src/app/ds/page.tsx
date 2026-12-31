import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import {
  Button,
  Card,
  EmptyState,
  Icon,
  ICONS,
  List,
  Photo,
  Row,
  SectionTitle,
  TabBar,
  Tile,
  Toast,
  type IconName,
} from '@/DS';
import { ComboItem, ProductItem, ReviewCard } from '@/components/cards';
import { productOf } from '@/data/products';
import { FEED } from '@/data/reviews';
import { ChipDemo, ColorDemo, FieldDemo, PopupDemo } from './demos';
import styles from './ds.module.css';

export const metadata: Metadata = {
  title: '바름 디자인 시스템',
  robots: { index: false },
};

const COLORS: {
  title: string;
  items: [token: string, value: string, use: string][];
}[] = [
  {
    title: '바탕과 면',
    items: [
      ['bg', '#F2F2F2', '화면 바탕'],
      ['surface', '#FFFFFF', '카드, 입력칸'],
      ['fill', '#F4F4F4', '카드 안의 칸과 칩'],
      ['off', '#E6E6E9', '누를 수 없는 버튼'],
      ['popup', '#232228', '팝업'],
      ['popup-item', '#34323B', '팝업 안의 칸'],
      ['menu-selected', '#E3E3E3', '고른 하단 메뉴'],
    ],
  },
  {
    title: '글자',
    items: [
      ['ink', '#2B2A30', '제목, 본문'],
      ['strong', '#4D4B55', '사진 위 기간, 브랜드'],
      ['secondary', '#5C5A64', '칩, 바로가기 이름'],
      ['sub', '#6B6774', '설명, 자리글'],
      ['tertiary', '#7B7885', '카드 제목, 작은 정보'],
      ['caption', '#8B8894', '사람 수, 로그아웃'],
      ['disabled', '#A9A7B0', '비활성'],
    ],
  },
  {
    title: '버튼과 고른 것',
    items: [
      ['main', '#343436', '주요 버튼'],
      ['picked', '#FFC6DC → #D9D0FF', '고른 피부'],
      ['selected', '#34323B', '고른 리뷰 칩'],
      ['pink', '#FE8DB9', '저장됨, 입력 중'],
      ['picked-solid', '#FFC6DC', '고른 제품'],
    ],
  },
  {
    title: '선',
    items: [
      ['separator', '#D5D4DA', '정보 사이 세로선'],
      ['divider', '#EFEFF1', '줄 사이 가로선'],
    ],
  },
];

const TEXTS: [token: string, value: string, use: string, sample: string][] = [
  ['title2', '28/38 Bold', '화면 제목', '피부타입을 골라주세요!'],
  ['title3', '24/32 Bold', '질문 제목', '어떤 이름으로 불러드릴까요?'],
  ['heading1', '22/30 Bold', '팝업 제목', '어떤 얼굴과 비슷해요?'],
  ['headline1', '18/26 Bold', '큰 카드 제목', '패드 3분 올리고 바르면'],
  ['body1-bold', '16/22 Bold', '묶음 제목', '최근 검색어'],
  ['body1-semibold', '16/22 SemiBold', '목록 제목, 버튼', '진정 세럼'],
  ['body1-medium', '16/22 Medium', '결과, 입력값', '안 당겨요'],
  ['label1-medium', '14/20 Medium', '카드 제목', '시간이 지나니'],
  ['label1', '14/20 Regular', '작은 정보, 칩', '수부지'],
  ['caption1', '12/16 Regular', '이름표', '화장 전'],
];

const RADII = [8, 12, 16, 20, 24, 28];
const WHITE: IconName[] = [
  'plus',
  'save',
  'apple',
  'close-white',
  'camera-white',
  'drop-white',
];

const Section = ({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) => (
  <section id={id} className={styles.section}>
    <h2>{title}</h2>
    {note && <p className={styles.note}>{note}</p>}
    {children}
  </section>
);

const NAV = [
  ['color', '색'],
  ['text', '글자'],
  ['shape', '모양'],
  ['icon', '아이콘'],
  ['button', '버튼'],
  ['chip', '칩'],
  ['field', '입력'],
  ['card', '카드와 목록'],
  ['popup', '팝업'],
  ['menu', '메뉴와 안내'],
];

export default function DesignSystemPage() {
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <img src="/brand/logo-small.svg" alt="바름" width={88} height={32} />
        <h1>디자인 시스템</h1>
      </header>
      <nav className={styles.nav} aria-label="바로 가기">
        {NAV.map(([id, name]) => (
          <a key={id} href={`#${id}`}>
            {name}
          </a>
        ))}
      </nav>

      <Section
        id="color"
        title="색"
        note="색은 고른 것과 저장에만 쓰고, 주요 버튼은 진회색으로 둡니다."
      >
        {COLORS.map((group) => (
          <div key={group.title}>
            <h3>{group.title}</h3>
            <ul className={styles.colors}>
              {group.items.map(([token, value, use]) => (
                <li key={token}>
                  <span style={{ background: `var(--${token})` }} />
                  <b>{use}</b>
                  <code>--{token}</code>
                  <small>{value}</small>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section
        id="text"
        title="글자"
        note="글꼴은 Pretendard, 자간은 모두 -2%입니다."
      >
        <ul className={styles.texts}>
          {TEXTS.map(([token, value, use, sample]) => (
            <li key={token}>
              <p style={{ font: `var(--t-${token})` }}>{sample}</p>
              <span>{use}</span>
              <code>
                --t-{token} · {value}
              </code>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="shape"
        title="모양"
        note="카드와 버튼은 좌우 12px, 글자는 20px에 맞춥니다."
      >
        <ul className={styles.shapes}>
          {RADII.map((r) => (
            <li key={r}>
              <span style={{ borderRadius: `var(--r-${r})` }} />
              <code>--r-{r}</code>
            </li>
          ))}
          <li>
            <span
              style={{
                borderRadius: 'var(--r-20)',
                boxShadow: 'var(--shadow)',
              }}
            />
            <code>--shadow</code>
          </li>
          <li>
            <span
              style={{
                borderRadius: 'var(--r-20)',
                boxShadow: 'var(--shadow-float)',
              }}
            />
            <code>--shadow-float</code>
          </li>
        </ul>
      </Section>

      <Section
        id="icon"
        title="아이콘"
        note="피그마에서 내보낸 그대로이고, 색과 크기가 정해져 있습니다."
      >
        <ul className={styles.icons}>
          {(Object.keys(ICONS) as IconName[]).map((name) => (
            <li key={name}>
              <span data-dark={WHITE.includes(name) || undefined}>
                <Icon name={name} />
              </span>
              <code>{name}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="button"
        title="버튼"
        note="진회색 버튼은 한 화면에 하나만 둡니다."
      >
        <div className={styles.grid}>
          <figure>
            <Button>시작하기</Button>
            <figcaption>lg 56</figcaption>
          </figure>
          <figure>
            <Button disabled>다음</Button>
            <figcaption>누를 수 없음</figcaption>
          </figure>
          <figure>
            <Button size="md">이 조합 저장</Button>
            <figcaption>md 52</figcaption>
          </figure>
          <figure>
            <Button size="sm">리뷰 올리기</Button>
            <figcaption>sm 48 · 카드 안</figcaption>
          </figure>
          <figure>
            <div className={styles.row}>
              <Button size="xs" variant="surface">
                고치기
              </Button>
            </div>
            <figcaption>xs 36 · surface</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="chip" title="칩">
        <ChipDemo />
      </Section>
      <Section id="field" title="입력">
        <FieldDemo />
      </Section>

      <Section id="card" title="카드와 목록">
        <div className={styles.grid}>
          <figure>
            <Card
              icon="sparkle"
              title="이 제품이 들어간 조합"
              side="닮은 사람부터"
            >
              <List>
                {productOf('sunscreen')
                  .combos!.slice(0, 2)
                  .map((c) => (
                    <li key={c.reviewId}>
                      <ComboItem
                        id={c.reviewId}
                        title={c.title}
                        photo={c.photo}
                        meta={['건성', '각질', '5일째']}
                      />
                    </li>
                  ))}
              </List>
            </Card>
            <figcaption>Card · List · ListItem</figcaption>
          </figure>
          <figure>
            <Card icon="plus-line" title="같이 많이 써요">
              <List>
                {['tint', 'cushion'].map((s) => (
                  <li key={s}>
                    <ProductItem product={productOf(s)} />
                  </li>
                ))}
              </List>
            </Card>
            <figcaption>사진이 없으면 그림</figcaption>
          </figure>
          <figure>
            <ColorDemo />
            <figcaption>Colors</figcaption>
          </figure>
          <figure>
            <Row gap={8} start={0}>
              {FEED.slice(0, 2).map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </Row>
            <figcaption>Row · PhotoCard</figcaption>
          </figure>
          <figure>
            <div className={styles.row}>
              <Tile name="화장 전" pressed>
                <Icon name="sun" scale={0.8} />
              </Tile>
              <Tile shape="square" name="토너" href="/search?q=토너">
                <img
                  src="/photos/icon-toner.webp"
                  alt=""
                  width={46}
                  height={46}
                />
              </Tile>
            </div>
            <figcaption>Tile · round, square</figcaption>
          </figure>
          <figure>
            <SectionTitle large side="닮은 사람부터">
              더 많은 조합
            </SectionTitle>
            <figcaption>SectionTitle</figcaption>
          </figure>
          <figure>
            <div className={styles.photo}>
              <Photo photo={FEED[0].hero!} />
            </div>
            <figcaption>Photo · 부모를 꽉 채움</figcaption>
          </figure>
          <figure>
            <EmptyState
              title="아직 저장한 조합이 없어요"
              description="마음에 드는 조합의 책갈피를 눌러보세요"
            >
              <Button size="sm" href="/home">
                조합 둘러보기
              </Button>
            </EmptyState>
            <figcaption>EmptyState</figcaption>
          </figure>
        </div>
      </Section>

      <Section
        id="popup"
        title="팝업"
        note="화면을 어둡게 하고, 하나만 묻습니다."
      >
        <PopupDemo />
      </Section>

      <Section id="menu" title="메뉴와 안내">
        <div className={styles.grid}>
          <figure>
            <TabBar
              addHref="/upload"
              tabs={[
                { label: '홈', icon: 'home', href: '/home', current: true },
                { label: '저장', icon: 'saved', href: '/saved' },
              ]}
            />
            <figcaption>TabBar</figcaption>
          </figure>
          <figure className={styles.toast}>
            <Toast message="알림 화면은 준비 중이에요" />
            <figcaption>Toast</figcaption>
          </figure>
        </div>
      </Section>
    </main>
  );
}
