import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

type Ctx = { params: Promise<{ slug: string; routeId: string }> };

// Solicitudes por enlace de una ruta: interruptor, zona, ventana, textos para compartir y enlace (también es el del QR).
export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug, routeId } = await params;
  return proxyAffiliate(req, slug, `/routes/${routeId}/announcement`, 'GET');
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, routeId } = await params;
  return proxyAffiliate(req, slug, `/routes/${routeId}/announcement`, 'PUT');
}
