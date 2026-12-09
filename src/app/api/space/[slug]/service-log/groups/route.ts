import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Registro de servicios — proxy a /api/affiliates/{id}/... (permisos los exige el API).
type Ctx = { params: Promise<{ slug: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  return proxyAffiliate(req, slug, `/service-category-groups`, 'GET');
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  return proxyAffiliate(req, slug, `/service-category-groups`, 'POST');
}
