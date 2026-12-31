'use client';

import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Photo, type PhotoSource } from './Photo';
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

/** 넣은 사진과 사진 넣기를 한 줄에 세 칸씩 크게 놓는다 */
export const PhotoGrid = ({ children }: { children: ReactNode }) => (
  <div className={styles.grid}>{children}</div>
);

/** 넣은 사진 한 칸. 사진을 누르면 크게 보고, 오른쪽 위 X로만 지운다. */
export const AddedPhoto = ({
  photo,
  label,
  onOpen,
  onRemove,
}: {
  photo: PhotoSource;
  label: string;
  onOpen: () => void;
  onRemove: () => void;
}) => (
  <div className={styles.added}>
    <button
      type="button"
      className={styles.open}
      aria-label={`${label} 크게 보기`}
      onClick={onOpen}
    >
      <Photo photo={photo} />
    </button>
    <button
      type="button"
      className={styles.remove}
      aria-label={`${label} 지우기`}
      onClick={onRemove}
    >
      <span>
        <Icon name="close-white" />
      </span>
    </button>
  </div>
);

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
