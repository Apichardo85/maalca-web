// /{autor}/obras/{obra}/compra — la compra directa del EPUB: regreso de Stripe (?session_id) o enlace del correo (?t).
// Personal: sin caché y fuera de los buscadores.
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getCreatorAuthor, getWorkPurchase } from '@/lib/creator';
import { PurchaseView } from '@/components/public/creator/PurchaseView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { robots: { index: false, follow: false } };

interface PageProps {
  params: Promise<{ slug: string; work: string }>;
  searchParams: Promise<{ session_id?: string; t?: string }>;
}

export default async function PurchasePage({ params, searchParams }: PageProps) {
  const { slug, work } = await params;
  const { session_id: sessionId, t: token } = await searchParams;
  const [author, purchase] = await Promise.all([getCreatorAuthor(slug), getWorkPurchase({ sessionId, token })]);
  if (!author || !purchase || purchase.authorSlug !== slug || purchase.workSlug !== work) notFound();
  return <PurchaseView author={author} purchase={purchase} />;
}
