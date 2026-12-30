import { Icon } from './Icon';
import styles from './Keyword.module.css';

/** 최근 검색어. 이름을 누르면 다시 검색하고, x를 누르면 지운다. */
export function Keyword({
  label,
  onClick,
  onRemove,
}: {
  label: string;
  onClick: () => void;
  onRemove: () => void;
}) {
  return (
    <span className={styles.keyword}>
      <button type="button" onClick={onClick}>
        {label}
      </button>
      <button type="button" onClick={onRemove} aria-label={`${label} 지우기`}>
        <Icon name="close-chip" box={12} />
      </button>
    </span>
  );
}
