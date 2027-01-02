import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { PostedBack } from '@/components/PostedBack';
import { Toaster } from '@/components/Toaster';
import { ROUTE } from '@/lib/demo';
import './global.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: '바름',
  description: '바르기 전에, 바름. 먼저 발라본 사람들의 후기부터 봐요.',
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: '#f2f2f2',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ROUTE }} />
      </head>
      <body>
        <Providers>{children}</Providers>
        <Toaster />
        <PostedBack />
      </body>
    </html>
  );
}
