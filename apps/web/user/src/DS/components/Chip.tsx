import styles from './Chip.module.css';

interface Props {
  label: string;
  selected?: boolean;
  /** skin은 내 피부를 고를 때(핑크), review는 리뷰를 쓸 때(진회색) */
  tone?: 'skin' | 'review';
  /** 흰 카드가 아니라 화면 바탕에 바로 놓을 때 page */
  on?: 'card' | 'page';
  onClick: () => void;
}

export function Chip({
  label,
  selected = false,
  tone = 'skin',
  on = 'card',
  onClick,
}: Props) {
  return (
    <button
      type="button"
      className={styles.chip}
      data-tone={tone}
      data-on={on}
      aria-pressed={selected}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

/** 칩을 줄바꿈하며 늘어놓는다 */
export function Chips({
  tone = 'skin',
  children,
}: {
  tone?: 'skin' | 'review';
  children: React.ReactNode;
}) {
  return (
    <div className={styles.chips} data-tone={tone}>
      {children}
    </div>
  );
}
