import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; routeId: string }> };

// Embarques: convierte solicitudes en paradas de la ruta.
export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug, routeId } = await params;
  return proxyAffiliate(slug, 'POST', `routes/${routeId}/pickup-stops`, await req.json());
}
