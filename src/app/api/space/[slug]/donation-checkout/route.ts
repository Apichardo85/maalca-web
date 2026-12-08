import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Cobro externo del botón de donar (Community) -- ver ExternalCheckout.cs en maalca-api.
// Mismo patron proxy que /causas. GET 204 = sin cobro externo configurado.

async function resolve(slug: string) {
  const token = await getMaalcaApiToken();
  if (!token) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return { error: NextResponse.json({ error: 'not_found' }, { status: 404 }) };
  return { token, affiliate };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await resolve(slug);
  if ('error' in r) return r.error;

  const apiRes = await fetch(`${API}/api/affiliates/${r.affiliate.id}/donation-checkout`, {
    headers: { Authorization: `Bearer ${r.token}`, 'X-Affiliate-Id': r.affiliate.id },
    cache: 'no-store',
  });
  if (apiRes.status === 204) return new NextResponse(null, { status: 204 });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await resolve(slug);
  if ('error' in r) return r.error;

  const body = await req.json().catch(() => ({}));
  const apiRes = await fetch(`${API}/api/affiliates/${r.affiliate.id}/donation-checkout`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${r.token}`,
      'X-Affiliate-Id': r.affiliate.id,
    },
    body: JSON.stringify(body),
  });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await resolve(slug);
  if ('error' in r) return r.error;

  const apiRes = await fetch(`${API}/api/affiliates/${r.affiliate.id}/donation-checkout`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${r.token}`, 'X-Affiliate-Id': r.affiliate.id },
  });
  return new NextResponse(null, { status: apiRes.status === 404 ? 204 : apiRes.status });
}
