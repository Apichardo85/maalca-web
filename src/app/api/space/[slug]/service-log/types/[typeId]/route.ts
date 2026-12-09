import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Registro de servicios — proxy a /api/affiliates/{id}/... (permisos los exige el API).
type Ctx = { params: Promise<{ slug: string; typeId: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, typeId } = await params;
  return proxyAffiliate(req, slug, `/service-types/${typeId}`, 'PUT');
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { slug, typeId } = await params;
  return proxyAffiliate(req, slug, `/service-types/${typeId}`, 'DELETE');
}
