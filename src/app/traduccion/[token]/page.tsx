// /traduccion/{token} — revisión de una traducción por la revisora asignada (llega por correo).
// Sin cuenta: el enlace firmado solo abre esta obra en este idioma, y deja de abrir si el autor la retira.
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ReviewView, type PublicTranslationReview } from './ReviewView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false }, title: 'Revisión de traducción · MaalCa' };

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export default async function TranslationReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const res = await fetch(`${API}/api/public/translation-review/${encodeURIComponent(token)}`, { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) notFound();
  const review = (await res.json()) as PublicTranslationReview;
  return <ReviewView token={token} initial={review} />;
}
