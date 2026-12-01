import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PRINT_BUCKET, ensurePrintBucket } from '@/lib/print/storage';

/**
 * maalca-api (ReaderMailer.SignPrintFilesAsync) pide enlaces firmados de descarga de los PDF de impresión para que
 * Lulu los baje (revisión y trabajo de impresión). Mismo secreto que /api/internal/notifications. Responde
 * { urls: { [ruta]: url } }; una ruta que no existe no sale.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  if ((request.headers.get('x-internal-secret') || '') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const paths: string[] = Array.isArray(body?.paths) ? body.paths.filter((p: unknown) => typeof p === 'string' && p.length < 300 && !p.includes('..')) : [];
  const expiresIn = Math.min(Math.max(Number(body?.expiresIn) || 3600, 60), 7 * 24 * 3600);
  if (paths.length === 0) return NextResponse.json({ urls: {} });

  await ensurePrintBucket();
  const { data, error } = await supabaseAdmin().storage.from(PRINT_BUCKET).createSignedUrls(paths, expiresIn);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const urls: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
  return NextResponse.json({ urls });
}
