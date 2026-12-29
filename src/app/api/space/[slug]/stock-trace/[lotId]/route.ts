import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Trazabilidad de un lote en CSV (a quién se vendió, para un retiro del mercado). El API arma el archivo.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string; lotId: string }> }) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { slug, lotId } = await params;
  if (!GUID.test(lotId)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const apiRes = await fetch(`${API}/api/affiliates/${affiliate.id}/inventory-lots/${lotId}/trace.csv`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': affiliate.id },
    cache: 'no-store',
  });
  if (!apiRes.ok) return NextResponse.json({ error: 'not_found' }, { status: apiRes.status });
  return new NextResponse(await apiRes.text(), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': apiRes.headers.get('Content-Disposition') ?? `attachment; filename="lote-${lotId}.csv"`,
    },
  });
}
