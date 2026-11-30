import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Comprar el EPUB de una obra (WorkView → BuyEbook). Las direcciones de regreso las arma el servidor con el
// origen de esta petición: el comprador vuelve a /{autor}/obras/{obra}/compra con el id de la sesión de Stripe.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  const workSlug = typeof body?.workSlug === 'string' ? body.workSlug : '';
  if (!slug || !workSlug || typeof body?.email !== 'string') {
    return NextResponse.json({ error: { code: 'INVALID_INPUT', message: 'Faltan datos.' } }, { status: 400 });
  }
  if (typeof body?.website === 'string' && body.website) {
    return NextResponse.json({ error: { code: 'INVALID_INPUT', message: 'No se pudo.' } }, { status: 400 }); // campo trampa
  }

  const origin = req.nextUrl.origin;
  const workPath = `/${encodeURIComponent(slug)}/obras/${encodeURIComponent(workSlug)}`;
  const apiRes = await fetch(`${API}/api/public/affiliates/${encodeURIComponent(slug)}/works/${encodeURIComponent(workSlug)}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      buyerName: typeof body.name === 'string' ? body.name : null,
      buyerEmail: body.email,
      language: body.language === 'en' ? 'en' : 'es',
      successUrl: `${origin}${workPath}/compra?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}${workPath}`,
    }),
    cache: 'no-store',
  });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}
