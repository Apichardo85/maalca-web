import { NextRequest, NextResponse } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; jobId: string }> };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Vuelve a poner en cola un trabajo que falló o murió.
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { slug, jobId } = await params;
  if (!GUID.test(jobId)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return proxyAffiliate(slug, 'POST', `integrations/jobs/${jobId}/retry`);
}
