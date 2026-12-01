// /imprimir/{slug}/{workId} — interior del libro impreso (tapa blanda) listo para KDP Print, IngramSpark o Lulu.
// Se abre desde la ficha de la obra (botón "Edición impresa (PDF)"); fuera del panel para que solo se imprima
// el libro. El PDF lo hace Chrome con "Guardar como PDF": tamaño de página real, márgenes de espejo, encabezados
// y números de página por CSS de impresión, fuentes incrustadas. Sin dependencias ni servicios nuevos.
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getMaalcaApiToken } from '@/lib/api-auth';
import type { WorkChapter, WorkDetail } from '@/lib/creator';
import { PrintEdition } from './PrintEdition';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Edición impresa', robots: { index: false, follow: false } };

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

interface SpaceResponse { business: { id: string; name: string; businessType: string } }

export default async function PrintPage({ params }: { params: Promise<{ slug: string; workId: string }> }) {
  const { slug, workId } = await params;
  const token = await getMaalcaApiToken();
  if (!token) redirect(`/login?redirect=${encodeURIComponent(`/imprimir/${slug}/${workId}`)}`);

  const spaceRes = await fetch(`${API}/api/space/${slug}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!spaceRes.ok) notFound();
  const space: SpaceResponse = await spaceRes.json();
  const id = space.business.id;
  const headers = { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': id };

  const detailRes = await fetch(`${API}/api/affiliates/${id}/works/${encodeURIComponent(workId)}`, { headers, cache: 'no-store' });
  if (!detailRes.ok) notFound();
  const detail: WorkDetail = await detailRes.json();

  const chapters = await Promise.all(
    detail.chapters
      .slice()
      .sort((a, b) => a.number - b.number)
      .map(async (c) => {
        const r = await fetch(`${API}/api/affiliates/${id}/works/${detail.work.id}/chapters/${c.id}`, { headers, cache: 'no-store' });
        return r.ok ? ((await r.json()) as WorkChapter) : { ...c, workId: detail.work.id, contentHtml: '' };
      }),
  );

  // La obra puede ser del autor o (vista desde el sello) de un autor del sello: el nombre del libro sale de la firma.
  const byline = detail.work.byline || (detail.work as { authorName?: string }).authorName || space.business.name;
  return <PrintEdition work={detail.work} chapters={chapters} byline={byline} backHref={`/space/${slug}/works`} />;
}
