import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Ajustes de la plataforma (/ops): /api/ops/platform/** → /api/ops/platform/** (el API valida admin y Owner).
type Ctx = { params: Promise<{ path: string[] }> };

async function forward(req: NextRequest, { params }: Ctx) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { path } = await params;
  const hasBody = req.method !== 'GET';
  const apiRes = await fetch(`${API}/api/ops/platform/${path.map(encodeURIComponent).join('/')}`, {
    method: req.method,
    headers: { Authorization: `Bearer ${token}`, ...(hasBody ? { 'Content-Type': 'application/json' } : {}) },
    body: hasBody ? await req.text() : undefined,
    cache: 'no-store',
  });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

export const GET = forward;
export const PUT = forward;
