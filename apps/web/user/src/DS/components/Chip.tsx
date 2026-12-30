import styles from './Chip.module.css';

interface Props {
  label: string;
  selected?: boolean;
  /** skin은 내 피부를 고를 때(핑크), review는 리뷰를 쓸 때(진회색) */
  tone?: 'skin' | 'review';
  onClick: () => void;
}

export function Chip({
  label,
  selected = false,
  tone = 'skin',
  onClick,
}: Props) {
  return (
    <button
      type="button"
      className={styles.chip}
      data-tone={tone}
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
