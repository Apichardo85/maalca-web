import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; routeId: string; stopId: string }> };

// Embarques: marcar recibido (o desmarcar) un pago por Zelle o Cash App. Devuelve el cuadre de la ruta.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { slug, routeId, stopId } = await params;
  return proxyAffiliate(slug, 'PATCH', `routes/${routeId}/stops/${stopId}/payment`, await req.json());
}
