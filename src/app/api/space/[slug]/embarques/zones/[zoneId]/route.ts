import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; zoneId: string }> };

// Embarques: editar o borrar una zona (si está en uso, el API la desactiva).
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, zoneId } = await params;
  return proxyAffiliate(slug, 'PUT', `embarques/zones/${zoneId}`, await req.json());
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { slug, zoneId } = await params;
  return proxyAffiliate(slug, 'DELETE', `embarques/zones/${zoneId}`);
}
