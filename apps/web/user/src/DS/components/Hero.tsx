import { Meta } from './Meta';
import { Photo, type PhotoSource } from './Photo';
import styles from './Hero.module.css';

interface Props {
  photo?: PhotoSource;
  /** 사진이 없을 때 보여줄 그림 주소 */
  art?: string;
  /** 제품 화면에서 색상 사진처럼 정사각형에 가까운 사진을 맨 위에 채운다 */
  cover?: boolean;
  /** review는 사진이 화면 끝까지, product는 제품이 잘 보이게 제목 위까지만 온다 */
  kind: 'review' | 'product';
  eyebrow: string;
  title: string;
  meta: string[];
}

/** 큰 사진 위에 제목을 얹은 상세 화면의 맨 위 */
export function Hero({ photo, art, cover, kind, eyebrow, title, meta }: Props) {
  return (
    <header
      className={styles.hero}
      data-kind={kind}
      data-cover={cover || undefined}
    >
      {photo && (
        <div key={photo.src} className={styles.photo}>
          <Photo photo={photo} />
        </div>
      )}
      {!photo && art && (
        <img className={styles.art} src={art} alt="" width={180} height={180} />
      )}
      <div className={styles.shade} />
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <Meta items={meta} />
    </header>
  );
}
