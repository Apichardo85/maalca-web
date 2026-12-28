import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; routeId: string }> };

// Embarques: solicitudes por enlace de la ruta, con su texto y su código para el QR.
export async function GET(_req: NextRequest, { params }: Ctx) {
  const { slug, routeId } = await params;
  return proxyAffiliate(slug, 'GET', `routes/${routeId}/announcement`);
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, routeId } = await params;
  return proxyAffiliate(slug, 'PUT', `routes/${routeId}/announcement`, await req.json());
}
