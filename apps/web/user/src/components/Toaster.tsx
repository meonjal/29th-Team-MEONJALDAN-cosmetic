'use client';

import { Toast } from '@/DS';
import { useToast } from '@/stores/toast';

/** 앱에 하나만 둔다. 띄울 때는 어디서든 toast('…')를 부른다. */
export function Toaster() {
  const shown = useToast();
  return (
    <Toast
      message={shown?.message ?? ''}
      id={shown?.id}
      leaving={shown?.leaving}
    />
  );
}
