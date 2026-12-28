import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

// Posible duplicado: une esta ficha con la ficha existente { targetId } (todo lo de esta pasa a la otra, por llave).
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const body = (await req.json().catch(() => null)) as { targetId?: string } | null;
  return proxyAffiliate(slug, 'POST', `customers/${encodeURIComponent(id)}/merge`, { targetId: body?.targetId ?? '' });
}
