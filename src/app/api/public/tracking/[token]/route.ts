import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

type Ctx = { params: Promise<{ token: string }> };

// Seguimiento de una recogida desde el navegador, mismo origen que la página: GET refresca, POST activa los avisos.
async function forward(token: string, suffix: string, init?: RequestInit) {
  try {
    const res = await fetch(`${API}/api/public/tracking/${encodeURIComponent(token)}${suffix}`, { ...init, cache: 'no-store' });
    if (res.status === 204) return new NextResponse(null, { status: 204 });
    return NextResponse.json((await res.json().catch(() => null)) ?? {}, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  return forward((await params).token, '');
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const body = await req.text();
  if (body.length > 5_000) return NextResponse.json({ error: 'too_large' }, { status: 413 });
  return forward((await params).token, '/subscriptions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
}
