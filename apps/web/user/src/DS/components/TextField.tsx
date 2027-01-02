import { useId, type ComponentProps } from 'react';
import { Icon } from './Icon';
import styles from './TextField.module.css';

type InputProps = Omit<
  ComponentProps<'input'>,
  'className' | 'aria-label' | 'onChange' | 'value' | 'type'
> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** 화면 바탕 위에 놓는 큰 입력칸. label은 화면 읽기 프로그램이 읽고, error에는 무엇을 고치면 되는지 적는다. */
export function TextField({
  label,
  error,
  onChange,
  ...input
}: InputProps & { error?: string }) {
  const errorId = useId();
  return (
    <div>
      <div className={styles.field}>
        <input
          {...input}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          aria-invalid={!!error}
          aria-describedby={errorId}
        />
      </div>
      <p id={errorId} className={styles.error} role="alert">
        {error}
      </p>
    </div>
  );
}

/** 뒤로 가기 옆에 놓는 검색칸. 적으면 지우기 버튼이 생긴다. */
export function SearchField({
  label,
  onChange,
  iconFirst = false,
  ...input
}: InputProps & { iconFirst?: boolean }) {
  return (
    <div className={styles.search} data-icon-first={iconFirst || undefined}>
      <input
        enterKeyHint="search"
        {...input}
        type="search"
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
      />
      {input.value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="검색어 지우기"
        >
          <Icon name="close-field" box={16} />
        </button>
      ) : iconFirst ? (
        <Icon name="search" box={20} scale={0.84} />
      ) : (
        <Icon name="search-field" box={20} />
      )}
    </div>
  );
}

/** 카드 안의 한 줄 입력. 이름이 왼쪽에 보인다. */
export function InputRow({ label, onChange, ...input }: InputProps) {
  return (
    <label className={styles.row}>
      <span>{label}</span>
      <input {...input} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
