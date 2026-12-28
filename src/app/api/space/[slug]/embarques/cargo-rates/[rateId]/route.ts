import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; rateId: string }> };

// Embarques: editar o borrar una tarifa (si está en uso, el API la desactiva).
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, rateId } = await params;
  return proxyAffiliate(slug, 'PUT', `embarques/cargo-rates/${rateId}`, await req.json());
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { slug, rateId } = await params;
  return proxyAffiliate(slug, 'DELETE', `embarques/cargo-rates/${rateId}`);
}
