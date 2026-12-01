import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Cotizar el envío del libro impreso a una dirección (BuyPrint). Opciones de Lulu con el total para el lector.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  const workSlug = typeof body?.workSlug === 'string' ? body.workSlug : '';
  if (!slug || !workSlug || !body?.address) return NextResponse.json({ error: { message: 'Faltan datos.' } }, { status: 400 });
  const apiRes = await fetch(`${API}/api/public/affiliates/${encodeURIComponent(slug)}/works/${encodeURIComponent(workSlug)}/print-quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: body.address, quantity: Number(body.quantity) || 1 }),
    cache: 'no-store',
  });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}
