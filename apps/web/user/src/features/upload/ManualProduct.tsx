'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AddedPhoto,
  AddPhoto,
  BackLink,
  Bottom,
  Button,
  Card,
  Cards,
  Chip,
  Chips,
  InputRow,
  PageTitle,
  PhotoGrid,
  PhotoViewer,
  TopBar,
} from '@/DS';
import { shrink } from '@/lib/photo';
import { addSteps } from '@/stores/draft';
import { toast } from '@/stores/toast';
import styles from './upload.module.css';

const CATEGORIES = [
  ['토너', '세럼', '크림', '선크림'],
  ['쿠션', '립', '패드', '기타'],
];

/** 목록에 없는 제품을 직접 적는다 */
export function ManualProduct() {
  const router = useRouter();
  const [brand, setBrand] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string>();
  const [viewing, setViewing] = useState(false);
  const done = brand.trim() && name.trim() && category;

  const add = () => {
    const slug = `my-${Date.now()}`;
    const title = name.trim();
    const product = {
      slug,
      brand: brand.trim(),
      name: title,
      nick: title,
      label: category === '기타' ? title : category!,
      category: category!,
      meta: [],
      reviewCount: 0,
      thumb: photo ? { src: photo } : undefined,
    };
    addSteps([{ productId: slug, product, color: color.trim() || undefined }]);
    router.replace('/upload');
  };

  return (
    <>
      <TopBar gap={12}>
        <BackLink href="/upload/product" />
      </TopBar>
      <PageTitle>어떤 제품이에요?</PageTitle>
      <Cards>
        <Card icon="sparkle" title="제품">
          <div className={styles.inputs}>
            <InputRow
              label="브랜드"
              placeholder="예) 페리페라"
              value={brand}
              onChange={setBrand}
              maxLength={30}
            />
            <InputRow
              label="제품 이름"
              placeholder="예) 무드 글로이 틴트"
              value={name}
              onChange={setName}
              maxLength={40}
            />
            <InputRow
              label="색상"
              placeholder="없으면 비워두세요"
              value={color}
              onChange={setColor}
              maxLength={20}
            />
          </div>
        </Card>
        <Card icon="drop" title="종류">
          <div className={styles.kinds}>
            {CATEGORIES.map((row) => (
              <Chips key={row[0]} tone="review">
                {row.map((c) => (
                  <Chip
                    key={c}
                    tone="review"
                    label={c}
                    selected={category === c}
                    onClick={() => setCategory(c)}
                  />
                ))}
              </Chips>
            ))}
          </div>
        </Card>
        <Card icon="camera" title="사진" side="없어도 돼요">
          <PhotoGrid>
            {photo ? (
              <AddedPhoto
                photo={{ src: photo }}
                label="제품 사진"
                onOpen={() => setViewing(true)}
                onRemove={() => setPhoto(undefined)}
              />
            ) : (
              <AddPhoto
                onPick={([file]) =>
                  shrink(file, 400).then(setPhoto, () =>
                    toast('열 수 없는 사진이에요. 다른 사진을 골라주세요'),
                  )
                }
              />
            )}
          </PhotoGrid>
        </Card>
      </Cards>
      {viewing && photo && (
        <PhotoViewer
          photos={[{ src: photo }]}
          start={0}
          label="제품 사진"
          onClose={() => setViewing(false)}
        />
      )}
      <Bottom>
        <Button size="md" disabled={!done} onClick={add}>
          추가하기
        </Button>
      </Bottom>
    </>
  );
}
