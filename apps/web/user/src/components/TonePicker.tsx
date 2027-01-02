'use client';

import { useState } from 'react';
import { Card, Chip, Chips } from '@/DS';
import { PERSONAL_COLORS, type PersonalColor } from '@/data/types';
import { ToneHelp } from './ToneHelp';

/** 퍼스널컬러 고르기. 모르는 사람이 많아서 가입할 때도 건너뛸 수 있다. */
export function TonePicker({
  value,
  onChange,
}: {
  value: PersonalColor | null;
  onChange: (value: PersonalColor | null) => void;
}) {
  const [helping, setHelping] = useState(false);
  return (
    <Card icon="sparkle-small" title="퍼스널컬러" side="안 골라도 돼요">
      <Chips>
        {PERSONAL_COLORS.map((t) => (
          <Chip
            key={t}
            label={t}
            selected={value === t}
            onClick={() => onChange(value === t ? null : t)}
          />
        ))}
        <Chip label="내 톤 찾기" onClick={() => setHelping(true)} />
      </Chips>
      {helping && (
        <ToneHelp
          onClose={() => setHelping(false)}
          onPick={(t) => {
            onChange(t);
            setHelping(false);
          }}
        />
      )}
    </Card>
  );
}
