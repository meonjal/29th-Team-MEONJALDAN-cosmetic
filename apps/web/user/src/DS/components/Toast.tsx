import styles from './Toast.module.css';

interface Props {
  message: string;
  /** 바뀌면 같은 말이어도 새로 올라온다 */
  id?: number;
  leaving?: boolean;
}

/** 화면 아래에 잠깐 떴다 사라지는 안내. 비어 있으면 보이지 않는다. 앱에서는 stores/toast의 toast()로 띄운다. */
export function Toast({ message, id, leaving }: Props) {
  return (
    <div className={styles.toast} role="status">
      {message && (
        <span key={id} data-leaving={leaving || undefined}>
          {message}
        </span>
      )}
    </div>
  );
}
