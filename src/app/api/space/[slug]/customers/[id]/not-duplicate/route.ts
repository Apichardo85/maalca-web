import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

// Posible duplicado: el dueño dice que no es la misma persona o empresa; se quita el aviso y ambas fichas siguen.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return proxyAffiliate(slug, 'POST', `customers/${encodeURIComponent(id)}/not-duplicate`);
}
