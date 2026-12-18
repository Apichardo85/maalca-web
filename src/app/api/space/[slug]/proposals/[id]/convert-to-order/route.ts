import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Cotización aceptada → pedido pendiente (idempotente en el API: si ya existe, devuelve ese).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await params;
  return proxyAffiliate(req, slug, `/proposals/${id}/convert-to-order`, 'POST');
}
