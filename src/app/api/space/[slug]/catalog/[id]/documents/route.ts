import { NextRequest } from 'next/server';
import { proxyAffiliate } from '@/lib/space-proxy';

// Documentos de un producto (ficha técnica, registro sanitario, certificado, manual).
// Proxy a /api/affiliates/{id}/inventory-items/{itemId}/documents (ProductDocumentEndpoints en maalca-api).
type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug, id } = await params;
  return proxyAffiliate(req, slug, `/inventory-items/${id}/documents`, 'GET');
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug, id } = await params;
  return proxyAffiliate(req, slug, `/inventory-items/${id}/documents`, 'POST');
}
