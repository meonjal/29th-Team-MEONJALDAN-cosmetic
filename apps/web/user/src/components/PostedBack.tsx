'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

let posted = false;

/** 리뷰를 올렸으면 true, 새 글을 쓰기 시작하면 false */
export const setPosted = (value: boolean) => {
  posted = value;
};

/** 리뷰를 올린 뒤 브라우저나 휴대폰으로 뒤로 가면, 지나온 글쓰기 화면 대신 홈을 연다. */
export function PostedBack() {
  const router = useRouter();
  // 먼저 등록한 쪽이 먼저 받는다. 글쓰기 화면이 보이지 않게 Next 라우터보다 앞서도록 layout에 둔다.
  useEffect(() => {
    const onBack = (e: PopStateEvent) => {
      if (!posted || !location.pathname.startsWith('/upload')) return;
      e.stopImmediatePropagation();
      router.replace('/home');
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [router]);
  return null;
}
