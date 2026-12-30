import styles from './Photo.module.css';

export interface PhotoSource {
  src: string;
  /** 칸보다 크게 놓고 일부만 보여줄 때, 칸을 100으로 본 [왼쪽, 위, 너비, 높이] */
  crop?: number[];
}

/** 부모를 꽉 채우는 사진. 크기와 모서리는 부모가 정한다. */
export function Photo({
  photo: { src, crop },
  alt = '',
}: {
  photo: PhotoSource;
  alt?: string;
}) {
  const [left, top, width, height] = crop ?? [0, 0, 100, 100];
  return (
    <span className={styles.photo}>
      <img
        src={src}
        alt={alt}
        style={{
          left: `${left}%`,
          top: `${top}%`,
          width: `${width}%`,
          height: `${height}%`,
        }}
      />
    </span>
  );
}
