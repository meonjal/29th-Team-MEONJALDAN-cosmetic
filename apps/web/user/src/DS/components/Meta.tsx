import styles from './Meta.module.css';

/** 피부타입, 고민, 기간처럼 짧은 정보를 세로선으로 나눠 적는다 */
export function Meta({
  items,
  small = false,
  tone,
}: {
  items: string[];
  small?: boolean;
  tone?: 'dark';
}) {
  return (
    <span
      className={styles.meta}
      data-small={small || undefined}
      data-tone={tone}
    >
      {items.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </span>
  );
}
