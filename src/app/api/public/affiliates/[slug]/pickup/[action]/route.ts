import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Solo estas tres: el resto del API público no se abre por aquí.
const TARGETS: Record<string, (slug: string) => string> = {
  estimate: (s) => `/api/public/affiliates/${s}/pickup-estimate`,
  request: (s) => `/api/public/affiliates/${s}/pickup-requests`,
  claim: (s) => `/api/public/store/${s}/pickup-requests/claim`,
};

/**
 * Formulario público de Embarques, mismo origen que la página (mismo patrón que /events). Así funciona también en la vista
 * previa de Vercel, cuyo dominio no está en el CORS del API. Reclamar lleva la sesión del cliente; las otras son anónimas.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; action: string }> }) {
  const { slug, action } = await params;
  const target = Object.hasOwn(TARGETS, action) ? TARGETS[action] : null;
  if (!target) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const body = await req.text();
  if (body.length > 50_000) return NextResponse.json({ error: 'too_large' }, { status: 413 });

  const auth = action === 'claim' ? req.headers.get('authorization') : null;
  try {
    const res = await fetch(`${API}${target(encodeURIComponent(slug))}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
      body,
      cache: 'no-store',
    });
    const data = await res.json().catch(() => null);
    return NextResponse.json(data ?? {}, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}
