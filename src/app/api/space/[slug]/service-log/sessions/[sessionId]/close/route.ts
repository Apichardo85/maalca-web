import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Registro de servicios — proxy a /api/affiliates/{id}/... (permisos los exige el API).
type Ctx = { params: Promise<{ slug: string; sessionId: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug, sessionId } = await params;
  return proxyAffiliate(req, slug, `/service-sessions/${sessionId}/close`, 'POST');
}
