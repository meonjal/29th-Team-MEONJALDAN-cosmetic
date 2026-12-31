'use client';

import { Bottom, Button, Cards } from '@/DS';
import { SkinPicker } from '@/components/SkinPicker';
import { TonePicker } from '@/components/TonePicker';
import { updateMe, useMe } from '@/stores/me';
import { useRouter } from 'next/navigation';

export function SkinForm() {
  const router = useRouter();
  const me = useMe();
  return (
    <>
      <Cards loose>
        <SkinPicker value={me} onChange={updateMe} />
        <TonePicker
          value={me.personalColor}
          onChange={(personalColor) => updateMe({ personalColor })}
        />
      </Cards>
      <Bottom>
        <Button
          disabled={!me.skinType || !me.concerns.length}
          onClick={() => router.push('/home')}
        >
          다음
        </Button>
      </Bottom>
    </>
  );
}
