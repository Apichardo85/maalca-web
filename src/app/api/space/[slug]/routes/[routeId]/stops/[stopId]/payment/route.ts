import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

// El dueño marca recibido (o deshace) un pago por Zelle o Cash App. Devuelve el cuadre recalculado.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ slug: string; routeId: string; stopId: string }> }) {
  const { slug, routeId, stopId } = await params;
  return proxyAffiliate(slug, 'PATCH', `routes/${routeId}/stops/${stopId}/payment`, await req.json());
}
