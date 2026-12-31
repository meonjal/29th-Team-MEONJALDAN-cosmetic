import styles from './Results.module.css';
import type { Result } from '@/data/types';

/** 시간이 지난 다음의 결과. 수가 있으면 그렇게 말한 사람 수를 붙인다. */
export const Results = ({ items }: { items: (string | Result)[] }) => (
  <ul className={styles.results}>
    {items.map((item) => {
      const [text, count] = typeof item === 'string' ? [item] : item;
      return (
        <li key={text}>
          {text}
          {count && <span>{count}</span>}
        </li>
      );
    })}
  </ul>
);
