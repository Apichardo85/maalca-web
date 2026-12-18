import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

type Ctx = { params: Promise<{ slug: string; id: string; docId: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, id, docId } = await params;
  return proxyAffiliate(req, slug, `/inventory-items/${id}/documents/${docId}`, 'PUT');
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { slug, id, docId } = await params;
  return proxyAffiliate(req, slug, `/inventory-items/${id}/documents/${docId}`, 'DELETE');
}
