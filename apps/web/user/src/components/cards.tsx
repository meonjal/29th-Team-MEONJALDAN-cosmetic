import { Grid, Icon, List, ListItem, PhotoCard, type PhotoSource } from '@/DS';
import { hasPage, nameOf, productOf } from '@/data/products';
import type { ComboStep, Product, Review } from '@/data/types';
import { SaveButton } from './SaveButton';
import styles from './cards.module.css';

export const skinOf = (r: Review) => [r.skinType, ...(r.concerns ?? [])];
export const photoOf = (r: Review) => r.photo ?? r.hero;
const oneLine = (text: string) => text.replace('\n', ' ');

/** 목록에 쓰는 제품 사진이나 그림 */
export const thumbOf = (p: Product) =>
  p.thumb
    ? { photo: p.thumb }
    : {
        art: p.art && (
          <img
            className={styles.art}
            src={p.art}
            alt=""
            width={40}
            height={40}
          />
        ),
      };

/** 홈과 검색, 저장에서 두 줄로 놓는 조합 카드 */
export const ReviewCard = ({ review }: { review: Review }) => (
  <PhotoCard
    href={`/reviews/${review.id}`}
    photo={photoOf(review)}
    title={review.card ?? oneLine(review.headline)}
    meta={[...skinOf(review), review.period]}
    action={<SaveButton id={review.id} title={oneLine(review.headline)} />}
  />
);

export const ReviewGrid = ({ reviews }: { reviews: Review[] }) => (
  <Grid>
    {reviews.map((r) => (
      <ReviewCard key={r.id} review={r} />
    ))}
  </Grid>
);

/** 저장할 수 있는 조합 한 줄 */
export const ComboItem = ({
  id,
  title,
  meta,
  photo,
}: {
  id: string;
  title: string;
  meta: string[];
  photo?: PhotoSource;
}) => (
  <ListItem
    title={title}
    meta={meta}
    photo={photo}
    href={`/reviews/${id}`}
    trailing={<SaveButton on="row" id={id} title={title} />}
  />
);

/** 제품 화면으로 가는 한 줄 */
export const ProductItem = ({
  product,
  small,
}: {
  product: Product;
  small?: boolean;
}) => (
  <ListItem
    small={small}
    title={product.name.replace('\n', ' ')}
    meta={
      small ? [product.brand] : [product.brand, `리뷰 ${product.reviewCount}개`]
    }
    {...thumbOf(product)}
    href={`/products/${product.slug}`}
    trailing={
      small ? (
        <span className={styles.count}>
          리뷰 {product.reviewCount}개<Icon name="chevron" box={16} />
        </span>
      ) : (
        <Icon name="chevron" box={16} />
      )
    }
  />
);

/** 바른 순서대로 놓인 제품 */
export const Steps = ({ steps }: { steps: ComboStep[] }) => (
  <List>
    {steps.map((step, i) => {
      const product = productOf(step);
      return (
        <li key={i}>
          <ListItem
            title={nameOf(product)}
            meta={
              [product.brand, step.color, step.note].filter(
                (v) => !!v,
              ) as string[]
            }
            {...thumbOf(product)}
            href={
              hasPage(product.slug) ? `/products/${product.slug}` : undefined
            }
          />
        </li>
      );
    })}
  </List>
);
