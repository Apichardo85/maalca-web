import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string }> };

// Embarques: bandeja de solicitudes (filtros en la URL) y carga a nombre de un cliente.
export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  return proxyAffiliate(slug, 'GET', `embarques/pickup-requests${req.nextUrl.search}`);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  return proxyAffiliate(slug, 'POST', 'embarques/pickup-requests', await req.json());
}
