import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string }> };

const STATUSES = new Set(['Pending', 'Running', 'Succeeded', 'Failed', 'Dead']);

// Trabajos de la bandeja de salida (los que fallaron, para reintentarlos). Solo se reenvía un estado conocido.
export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const status = req.nextUrl.searchParams.get('status');
  const qs = status && STATUSES.has(status) ? `?status=${status}` : '';
  return proxyAffiliate(slug, 'GET', `integrations/jobs${qs}`);
}
