import { Photo, type PhotoSource } from './Photo';
import styles from './Colors.module.css';

export interface Color {
  name: string;
  swatch: PhotoSource;
}

interface Props {
  label: string;
  colors: Color[];
  value?: string;
  /** 고른 색을 다시 누르면 undefined가 온다 */
  onChange: (name?: string) => void;
}

/** 제품 색상을 옆으로 넘겨 보며 고른다 */
export function Colors({ label, colors, value, onChange }: Props) {
  return (
    <div className={styles.fade}>
      <div className={styles.colors} role="group" aria-label={label}>
        {colors.map((c) => (
          <button
            key={c.name}
            type="button"
            aria-pressed={c.name === value}
            onClick={() => onChange(c.name === value ? undefined : c.name)}
          >
            <span className={styles.swatch}>
              <span>
                <Photo photo={c.swatch} />
              </span>
            </span>
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 카드 오른쪽 끝에서 내용이 흐려지며 더 있다는 걸 알려준다 */
export const FadeRight = ({
  gap,
  children,
}: {
  gap?: number;
  children: React.ReactNode;
}) => (
  <div className={styles.fade}>
    <div className={styles.colors} style={{ gap }}>
      {children}
    </div>
  </div>
);
