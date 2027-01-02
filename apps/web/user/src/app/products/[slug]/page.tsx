import { notFound } from 'next/navigation';
import { hasPage } from '@/data/products';
import { ProductDetail } from '@/features/product';

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!hasPage(slug)) notFound();
  return <ProductDetail slug={slug} />;
}
