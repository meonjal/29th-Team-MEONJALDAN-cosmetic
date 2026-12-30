'use client';

import { Icon, type IconName } from './Icon';
import styles from './AddPhoto.module.css';

/** 회색 칸에 + 가 있는 사진 넣기. 고른 파일을 onPick으로 넘긴다. */
export function AddPhoto({
  onPick,
  multiple = false,
}: {
  onPick: (files: File[]) => void;
  multiple?: boolean;
}) {
  return (
    <label className={styles.add}>
      <Icon name="plus-photo" />
      <PhotoInput label="사진 넣기" multiple={multiple} onPick={onPick} />
    </label>
  );
}

/** 눈에 보이지 않는 파일 고르기. 보이는 버튼을 label로 감싸고 그 안에 넣는다. */
export function PhotoInput({
  label,
  multiple,
  onPick,
}: {
  label: string;
  multiple?: boolean;
  onPick: (files: File[]) => void;
}) {
  return (
    <input
      className="sr-only"
      type="file"
      accept="image/*"
      multiple={multiple}
      aria-label={label}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        if (files.length) onPick(files);
      }}
    />
  );
}

/** 채우기 전의 빈 칸 */
export const EmptyThumb = ({ icon }: { icon: IconName }) => (
  <span className={styles.add} data-round>
    <Icon name={icon} />
  </span>
);
