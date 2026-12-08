import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Exoneración de cobro desde /ops/negocios/{id} (solo Owner; lo valida el API).
// PUT { reason, plan, note } exonera; DELETE la quita.
async function forward(req: NextRequest, affiliateId: string, method: 'PUT' | 'DELETE') {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const apiRes = await fetch(`${API}/api/ops/affiliates/${affiliateId}/billing-exempt`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: method === 'PUT' ? JSON.stringify(await req.json()) : undefined,
  });

  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ affiliateId: string }> }) {
  const { affiliateId } = await params;
  return forward(req, affiliateId, 'PUT');
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ affiliateId: string }> }) {
  const { affiliateId } = await params;
  return forward(req, affiliateId, 'DELETE');
}
