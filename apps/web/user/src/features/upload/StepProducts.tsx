'use client';

import Link from 'next/link';
import {
  AddPhoto,
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  Colors,
  Icon,
  List,
  ListItem,
  PageTitle,
  Photo,
  TopBar,
} from '@/DS';
import { thumbOf } from '@/components/cards';
import { nameOf, productOf } from '@/data/products';
import { shrink } from '@/lib/photo';
import { updateDraft, useDraft } from '@/stores/draft';
import { toast } from '@/stores/toast';
import styles from './upload.module.css';

export function StepProducts() {
  const { photos, steps } = useDraft();

  const addPhotos = async (files: File[]) => {
    try {
      const added = await Promise.all(files.map((f) => shrink(f)));
      updateDraft({ photos: [...photos, ...added.map((src) => ({ src }))] });
    } catch {
      toast('열 수 없는 사진이에요. 다른 사진을 골라주세요');
    }
  };

  return (
    <>
      <TopBar gap={12}>
        <BackLink href="/home" />
        <p>1 / 2</p>
      </TopBar>
      <PageTitle>무엇을 발랐어요?</PageTitle>
      <Cards>
        <Card icon="camera" title="사진">
          <div className={styles.photos}>
            {photos.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={`사진 ${i + 1} 지우기`}
                onClick={() =>
                  updateDraft({ photos: photos.filter((_, n) => n !== i) })
                }
              >
                <Photo photo={p} />
              </button>
            ))}
            <AddPhoto multiple onPick={addPhotos} />
          </div>
        </Card>
        <Card icon="drop" title="바른 순서">
          <List>
            {steps.map((step, i) => {
              const product = productOf(step);
              return (
                <li key={step.productId}>
                  <ListItem
                    title={nameOf(product)}
                    meta={[
                      product.brand,
                      step.color ?? step.note ?? (i > 0 ? '바로 이어서' : ''),
                    ].filter(Boolean)}
                    {...thumbOf(product)}
                    trailing={
                      <button
                        type="button"
                        className={styles.remove}
                        aria-label={`${nameOf(product)} 빼기`}
                        onClick={() =>
                          updateDraft({
                            steps: steps.filter((s) => s !== step),
                          })
                        }
                      >
                        <Icon name="close-row" box={16} />
                      </button>
                    }
                  />
                  {product.colors && (
                    <div className={styles.colors}>
                      <Colors
                        label={`${nameOf(product)} 색상`}
                        colors={product.colors}
                        value={step.color}
                        onChange={(color) =>
                          updateDraft({
                            steps: steps.map((s) =>
                              s === step ? { ...s, color } : s,
                            ),
                          })
                        }
                      />
                    </div>
                  )}
                </li>
              );
            })}
            <li>
              <Link href="/upload/product" className={styles.addProduct}>
                <span>
                  <Icon name="plus-row" />
                </span>
                제품 추가
              </Link>
            </li>
          </List>
        </Card>
      </Cards>
      <Bottom>
        {steps.length ? (
          <Button size="md" href="/upload?step=2">
            다음
          </Button>
        ) : (
          <Button size="md" disabled>
            다음
          </Button>
        )}
      </Bottom>
    </>
  );
}
