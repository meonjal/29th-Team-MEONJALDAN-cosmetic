'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { setPosted } from '@/components/PostedBack';
import { StepResult } from './StepResult';
import { StepProducts } from './StepProducts';

/** 리뷰 올리기 두 단계. 뒤로 가기가 자연스럽도록 단계를 주소에 둔다. */
export function Upload() {
  useEffect(() => setPosted(false), []);
  return useSearchParams().get('step') === '2' ? (
    <StepResult />
  ) : (
    <StepProducts />
  );
}
