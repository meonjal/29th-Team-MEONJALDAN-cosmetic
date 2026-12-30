/**
 * public/icons에 있는 아이콘과 원래 크기. 색도 파일에 들어 있다.
 * 새 아이콘은 피그마에서 내보낸 SVG를 넣고 여기에 이름과 크기를 더한다.
 */
export const ICONS = {
  // 하단 메뉴와 위쪽 버튼
  home: 21.11,
  saved: 21.11,
  plus: 20,
  search: 18,
  profile: 22.22,
  back: 14.22,
  // 카드 제목
  clock: 14.32,
  camera: 14.32,
  sparkle: 14.32,
  'sparkle-small': 13.04,
  drop: 13.63,
  'moon-line': 13.83,
  comment: 13.33,
  swap: 13.33,
  repeat: 13.33,
  calendar: 13.83,
  'profile-line': 13.04,
  'plus-line': 12.35,
  // 저장: 사진 위 / 저장됨 / 목록 / 버튼
  save: 21.48,
  'save-on': 19.28,
  'save-row': 16.11,
  'save-button': 19.05,
  // 더하기, 고르기, 지우기
  'plus-photo': 15.43,
  'plus-muted': 15.43,
  'plus-row': 13.89,
  'plus-check': 12.35,
  check: 10.77,
  'close-input': 12,
  'close-field': 9.38,
  'close-row': 9.38,
  'close-chip': 8.92,
  'close-white': 9.38,
  chevron: 10.37,
  'chevron-small': 7.78,
  'search-field': 15,
  // 사진 버튼과 어두운 메뉴
  'camera-button': 20,
  'camera-white': 20,
  'drop-white': 20,
  // 홈 바로가기
  sun: 40,
  moon: 40,
  shield: 40,
  // 소셜 로그인
  google: 20,
  apple: 20,
  kakao: 20,
} as const;

export type IconName = keyof typeof ICONS;

/** 눈으로 봤을 때 가운데 오도록 피그마에서 살짝 옮긴 값 */
const NUDGE: Partial<Record<IconName, string>> = {
  back: '-0.75px 0',
  chevron: '0.22px 0',
  comment: '0 0.67px',
  drop: '0 -0.31px',
};

/** box는 아이콘이 차지하는 자리, scale은 같은 그림을 다른 크기로 쓸 때만 준다. 장식으로 처리하므로 아이콘만 있는 버튼에는 aria-label을 붙인다. */
export function Icon({
  name,
  box,
  scale = 1,
}: {
  name: IconName;
  box?: number;
  scale?: number;
}) {
  const size = ICONS[name] * scale;
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'grid',
        flex: 'none',
        placeItems: 'center',
        width: box ?? size,
        height: box ?? size,
      }}
    >
      <img
        src={`/icons/${name}.svg`}
        alt=""
        width={size}
        height={size}
        style={{ translate: NUDGE[name] }}
      />
    </span>
  );
}
