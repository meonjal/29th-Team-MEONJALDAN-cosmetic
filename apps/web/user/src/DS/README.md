# 바름 디자인 시스템

피그마 `BA-RM`의 앱 화면을 그대로 옮긴 토큰과 컴포넌트다. `npm run dev`를 켜고 http://localhost:4200/ds 에서 전체를 볼 수 있다.

| 파일          | 내용                                                             |
| ------------- | ---------------------------------------------------------------- |
| `tokens.css`  | 색, 글자, 모서리, 그림자, 움직임. 옆 주석이 피그마 변수 이름이다 |
| `base.css`    | 모든 화면에 깔리는 기본값                                        |
| `components/` | 공용 컴포넌트                                                    |
| `index.ts`    | 화면에서 가져다 쓰는 입구                                        |

```tsx
import { BackLink, Bottom, Button, Card, Cards, Screen, TopBar } from '@/DS';

<Screen>
  <TopBar>
    <BackLink href="/home" />
  </TopBar>
  <Cards>
    <Card icon="clock" title="시간이 지나니">
      …
    </Card>
  </Cards>
  <Bottom>
    <Button size="md">다음</Button>
  </Bottom>
</Screen>;
```

## 컴포넌트

| 이름                                                                            | 쓰는 곳                                                                                                |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `Screen` · `TopBar` · `BackLink` · `Bottom`                                     | 화면 틀, 맨 위 줄, 뒤로, 아래 버튼 자리                                                                |
| `PageTitle` · `SectionTitle` · `Hero`                                           | 화면 제목, 묶음 제목, 상세 화면의 큰 사진                                                              |
| `Cards` · `Card`                                                                | 아이콘 제목이 있는 흰 카드. 꼭 채워야 하면 `required`, 아니면 `side="안 써도 돼요"`                    |
| `List` · `ListItem` · `Meta`                                                    | 조합과 제품 한 줄, 세로선으로 나눈 정보                                                                |
| `PhotoCard` · `Row` · `Grid`                                                    | 사진 카드(`rank`를 주면 순위 배지), 옆으로 넘기기, 두 줄로 놓기                                        |
| `Photo` · `PhotoGrid` · `AddedPhoto` · `AddPhoto` · `PhotoInput` · `EmptyThumb` | 사진, 세 칸씩 놓기, 넣은 사진(X로만 지운다), 사진 넣기, 빈 칸                                          |
| `Colors` · `FadeRight`                                                          | 색상 고르기, 옆으로 넘기는 카드 안 목록                                                                |
| `Button`                                                                        | `size` lg 56 / md 52 / sm 48 / xs 36, `variant` main / surface / popup / popup-sub. `href`를 주면 링크 |
| `Chips` · `Chip` · `Keyword`                                                    | 고르기(`tone` skin / review, 화면 바탕에 바로 놓으면 `on="page"`), 최근 검색어                         |
| `TextField` · `SearchField` · `InputRow`                                        | 큰 입력칸, 검색칸, 카드 안 한 줄 입력                                                                  |
| `Popup`                                                                         | 진한 팝업. `kind` dialog(가운데, 한 번 확인) / sheet(아래, 몇 개 중에 고르기) / menu(아래, 할 일 목록) |
| `TabBar` · `Tile` · `Toast` · `EmptyState` · `Icon`                             | 하단 메뉴, 바로가기, 잠깐 뜨는 안내, 빈 화면, 아이콘                                                   |

## 규칙

- 저장이나 올리기처럼 결과가 바로 보이지 않는 행동 뒤에는 `stores/toast`의 `toast('이 조합을 저장했어요')`로 알려준다. 화면마다 `Toast`를 따로 두지 않는다.
- 색과 글자는 숫자 대신 토큰으로 쓴다. 예: `color: var(--sub)`, `font: var(--t-label1)`
- 검색하거나 길게 적는 일은 팝업에 넣지 않고 화면으로 만든다.
- `--error`는 고칠 것을 알리는 글자와 입력칸 테두리에만 쓴다. 색만 바꾸지 않고 무엇을 고치면 되는지 함께 적는다.
- 주요 버튼(진회색)은 한 화면에 하나만 둔다.
- 팝업에 버튼이 둘이면 권하는 쪽만 흰색 `popup`, 다른 쪽은 `popup-sub`로 둔다. 내용이 지워지는 쪽을 흰색으로 두지 않는다.
- 연핑크에서 라일락으로 가는 `--picked`는 내 피부와 퍼스널컬러로 고른 칩에만 쓴다. 리뷰를 쓸 때 고른 칩은 진회색이다.
- 아이콘은 피그마에서 내보낸 파일과 크기를 그대로 쓴다. 아이콘만 있는 버튼에는 `aria-label`을 붙인다.
- 시안의 상태바(44px)와 브라우저 바는 만들지 않는다. 위쪽 위치는 시안 값에서 44를 뺀다.
- 두 화면 이상에서 쓰면 DS에 두고, 한 화면에서만 쓰면 `features`에 둔다. 리뷰와 제품 데이터를 아는 것은 `components`에 둔다.
- DS는 `features`, `components`, `stores`, `data`를 가져오지 않는다.
- 움직임도 토큰으로 쓴다. 누르는 것은 `transition: var(--press)`와 `:active { scale: … }`, 나타나는 것은 `animation: var(--in-rise)`처럼 쓴다. 이미 그 상태로 열린 화면에서는 저장 같은 반응이 움직이지 않게 한다.
