import type { Metadata } from 'next';
import { Demo } from '@/features/demo';

export const metadata: Metadata = { title: '바름 시연' };

export default function DemoPage() {
  return <Demo />;
}
