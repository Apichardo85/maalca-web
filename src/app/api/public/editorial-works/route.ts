import { NextResponse } from 'next/server';
import { getPublicWorks } from '@/lib/creator';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Catálogo de maalca.com/editorial: las obras publicadas del sello que el Owner eligió en /ops (Negocios → sello →
// "Usar en /editorial"). Sin sello configurado: catálogo vacío. Las "próximamente" se quedan en la página del sello.
export async function GET() {
  const res = await fetch(`${API}/api/public/platform/editorial`, { next: { revalidate: 60 } }).catch(() => null);
  const imprint: { imprintSlug: string; imprintName: string; submissionsEmail: string | null } | null = res?.ok ? await res.json().catch(() => null) : null;
  const works = imprint ? ((await getPublicWorks(imprint.imprintSlug)) ?? []).filter((w) => !w.upcoming) : [];
  return NextResponse.json(
    { imprint, works },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  );
}
