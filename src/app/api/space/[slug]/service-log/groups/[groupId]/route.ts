import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Registro de servicios — proxy a /api/affiliates/{id}/... (permisos los exige el API).
type Ctx = { params: Promise<{ slug: string; groupId: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, groupId } = await params;
  return proxyAffiliate(req, slug, `/service-category-groups/${groupId}`, 'PUT');
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { slug, groupId } = await params;
  return proxyAffiliate(req, slug, `/service-category-groups/${groupId}`, 'DELETE');
}
