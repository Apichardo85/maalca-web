import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PRINT_BUCKET, ensurePrintBucket } from '@/lib/print/storage';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Subida de un PDF de la edición impresa: el API dice la ruta (y que este negocio es quien vende la obra); aquí
// se firma la subida y el navegador sube directo al almacenamiento privado (sin pasar por Vercel, que corta a 4.5 MB).
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { slug } = await params;
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const body = await req.json().catch(() => null);
  const workId = typeof body?.workId === 'string' ? body.workId : '';
  const kind = body?.kind === 'cover' ? 'cover' : body?.kind === 'interior' ? 'interior' : null;
  if (!workId || !kind) return NextResponse.json({ error: { message: 'Faltan datos.' } }, { status: 400 });

  const apiRes = await fetch(`${API}/api/affiliates/${affiliate.id}/works/${encodeURIComponent(workId)}/print-edition/file-path`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'X-Affiliate-Id': affiliate.id },
    body: JSON.stringify({ kind }),
    cache: 'no-store',
  });
  if (!apiRes.ok) return NextResponse.json({ error: { message: 'Solo quien vende la obra puede subir sus archivos.' } }, { status: 403 });
  const { path } = (await apiRes.json()) as { path: string };

  await ensurePrintBucket();
  const { data, error } = await supabaseAdmin().storage.from(PRINT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return NextResponse.json({ error: { message: error?.message ?? 'No se pudo preparar la subida.' } }, { status: 500 });
  return NextResponse.json({ bucket: PRINT_BUCKET, path: data.path, token: data.token });
}
