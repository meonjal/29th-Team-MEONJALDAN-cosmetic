'use client';

import { useState } from 'react';
import {
  Button,
  Card,
  Chip,
  Chips,
  Colors,
  Icon,
  InputRow,
  Keyword,
  Popup,
  SearchField,
  TextField,
} from '@/DS';
import { productOf } from '@/data/products';
import styles from './ds.module.css';

export function ChipDemo() {
  const [type, setType] = useState('건성');
  const [results, setResults] = useState(['촉촉해요']);
  return (
    <div className={styles.grid}>
      <figure>
        <Card icon="profile-line" title="피부타입">
          <Chips>
            {['지성', '건성', '수부지'].map((t) => (
              <Chip
                key={t}
                label={t}
                selected={t === type}
                onClick={() => setType(t)}
              />
            ))}
          </Chips>
        </Card>
        <figcaption>skin · 내 피부 고르기</figcaption>
      </figure>
      <figure>
        <Card icon="clock" title="시간이 지나니 어땠어요?" required>
          <Chips tone="review">
            {['안 번져요', '촉촉해요', '오래가요'].map((r) => (
              <Chip
                key={r}
                tone="review"
                label={r}
                selected={results.includes(r)}
                onClick={() =>
                  setResults(
                    results.includes(r)
                      ? results.filter((v) => v !== r)
                      : [...results, r],
                  )
                }
              />
            ))}
          </Chips>
        </Card>
        <figcaption>review · 리뷰 쓰기</figcaption>
      </figure>
      <figure>
        <div className={styles.row}>
          <Keyword
            label="선크림"
            onClick={() => undefined}
            onRemove={() => undefined}
          />
          <Keyword
            label="진정 패드"
            onClick={() => undefined}
            onRemove={() => undefined}
          />
        </div>
        <figcaption>Keyword · 최근 검색어</figcaption>
      </figure>
    </div>
  );
}

export function ColorDemo() {
  const [color, setColor] = useState<string | undefined>('딸기우유');
  return (
    <Card icon="drop" title="색상">
      <Colors
        label="색상 예시"
        colors={productOf('tint').colors!}
        value={color}
        onChange={setColor}
      />
    </Card>
  );
}

export function FieldDemo() {
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  return (
    <div className={styles.grid}>
      <figure>
        <TextField
          label="닉네임"
          placeholder="닉네임을 입력해주세요"
          value={name}
          onChange={setName}
        />
        <figcaption>TextField</figcaption>
      </figure>
      <figure>
        <TextField
          label="닉네임 오류 예시"
          value="바"
          onChange={() => undefined}
          readOnly
          error="2~12자까지 쓸 수 있어요."
        />
        <figcaption>TextField · error</figcaption>
      </figure>
      <figure>
        <div className={styles.row}>
          <SearchField
            label="리뷰 검색"
            placeholder="쓰고 있는 제품으로 리뷰 찾기"
            value={query}
            onChange={setQuery}
          />
        </div>
        <figcaption>SearchField</figcaption>
      </figure>
      <figure>
        <Card icon="sparkle" title="제품">
          <InputRow
            label="브랜드"
            placeholder="예) 페리페라"
            value={brand}
            onChange={setBrand}
          />
        </Card>
        <figcaption>InputRow · 카드 안</figcaption>
      </figure>
    </div>
  );
}

export function PopupDemo() {
  const [open, setOpen] = useState<'dialog' | 'sheet' | 'menu' | null>(null);
  const close = () => setOpen(null);
  return (
    <div className={styles.row}>
      <Button size="xs" variant="surface" onClick={() => setOpen('dialog')}>
        팝업 열기
      </Button>
      <Button size="xs" variant="surface" onClick={() => setOpen('sheet')}>
        시트 열기
      </Button>
      <Button size="xs" variant="surface" onClick={() => setOpen('menu')}>
        메뉴 열기
      </Button>
      {(open === 'dialog' || open === 'sheet') && (
        <Popup
          kind={open}
          title="팝업 제목"
          description="짧은 설명"
          onClose={close}
        >
          <p className={styles.popupBody}>내용이 들어가는 자리</p>
          <Button variant="popup" size="md" onClick={close}>
            고르기
          </Button>
        </Popup>
      )}
      {open === 'menu' && (
        <Popup kind="menu" title="메뉴" onClose={close}>
          <button type="button" onClick={close}>
            <Icon name="camera-white" />
            다른 사진 고르기
          </button>
          <button type="button" onClick={close}>
            <Icon name="drop-white" />
            기본 프로필로
          </button>
        </Popup>
      )}
    </div>
  );
}
