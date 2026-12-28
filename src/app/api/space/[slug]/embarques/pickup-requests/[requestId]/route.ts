import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; requestId: string }> };

// Embarques: corregir, cotizar, cancelar o devolver una solicitud al grupo.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { slug, requestId } = await params;
  return proxyAffiliate(slug, 'PATCH', `embarques/pickup-requests/${requestId}`, await req.json());
}
