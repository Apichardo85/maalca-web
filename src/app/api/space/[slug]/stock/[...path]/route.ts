import { NextRequest, NextResponse } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; path: string[] }> };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';

// Inventario por unidad (lotes, series, recepciones, proveedores): pasa tal cual a /api/affiliates/{id}/...
// Solo las rutas de esta pieza (lista blanca): el API valida dueño, rol y módulo.
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED: ((p: string[]) => boolean)[] = [
  (p) => p[0] === 'suppliers' && (p.length === 1 || (p.length === 2 && GUID.test(p[1]))),
  (p) => p[0] === 'inventory-settings' && p.length === 1,
  (p) => p[0] === 'inventory-receipts' && (p.length === 1 || (p.length === 2 && (p[1] === 'import' || GUID.test(p[1]))) || (p.length === 3 && GUID.test(p[1]) && p[2] === 'void')),
  (p) => p[0] === 'inventory-items' && p.length === 3 && GUID.test(p[1]) && ['tracking', 'lots', 'units'].includes(p[2]),
  (p) => p[0] === 'inventory-lots' && ((p.length === 2 && (p[1] === 'expiring' || GUID.test(p[1]))) || (p.length === 3 && GUID.test(p[1]) && ['adjust', 'trace'].includes(p[2]))),
  (p) => p[0] === 'orders' && p.length === 3 && GUID.test(p[1]) && ['serials', 'return-stock'].includes(p[2]),
];

async function forward(req: NextRequest, { params }: Ctx, method: Method) {
  const { slug, path } = await params;
  if (!ALLOWED.some((ok) => ok(path))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const query = method === 'GET' ? req.nextUrl.search : '';
  const body = method === 'GET' ? undefined : await req.json().catch(() => ({}));
  // Recepciones, lotes y devoluciones cambian la existencia que ve la tienda pública.
  const touchesStock = method !== 'GET' && ['inventory-receipts', 'inventory-lots', 'inventory-items', 'orders'].includes(path[0]);
  return proxyAffiliate(slug, method, `${path.join('/')}${query}`, body, touchesStock);
}

export const GET = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'POST');
export const PUT = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PUT');
export const PATCH = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PATCH');
