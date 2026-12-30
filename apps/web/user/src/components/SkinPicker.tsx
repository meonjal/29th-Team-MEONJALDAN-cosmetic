'use client';

import { useState } from 'react';
import { Card, Chip, Chips } from '@/DS';
import { CONCERNS, SKIN_TYPES, type Concern } from '@/data/types';
import type { SkinProfile } from '@/lib/feed';
import { SkinHelp } from './SkinHelp';

/** 피부타입과 고민 고르기. 가입할 때와 프로필을 고칠 때 같이 쓴다. */
export function SkinPicker({
  value: { skinType, concerns },
  onChange,
}: {
  value: SkinProfile;
  onChange: (value: Partial<SkinProfile>) => void;
}) {
  const [helping, setHelping] = useState(false);
  const toggle = (c: Concern) =>
    onChange({
      concerns: concerns.includes(c)
        ? concerns.filter((v) => v !== c)
        : [...concerns, c],
    });

  return (
    <>
      <Card icon="profile-line" title="피부타입">
        <Chips>
          {SKIN_TYPES.map((t) => (
            <Chip
              key={t}
              label={t}
              selected={skinType === t}
              onClick={() => onChange({ skinType: skinType === t ? null : t })}
            />
          ))}
          <Chip label="잘 모르겠어요" onClick={() => setHelping(true)} />
        </Chips>
      </Card>
      <Card icon="drop" title="피부 고민">
        <Chips>
          {CONCERNS.map((c) => (
            <Chip
              key={c}
              label={c}
              selected={concerns.includes(c)}
              onClick={() => toggle(c)}
            />
          ))}
        </Chips>
      </Card>
      {helping && (
        <SkinHelp
          onClose={() => setHelping(false)}
          onPick={(type) => {
            onChange({ skinType: type });
            setHelping(false);
          }}
        />
      )}
    </>
  );
}
