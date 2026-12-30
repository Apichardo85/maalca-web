import { NextRequest, NextResponse } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; path: string[] }> };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// Equipos (sedes, equipos, Calidad genérica, órdenes de servicio y rentas): pasa tal cual a /api/affiliates/{id}/...
// Solo las rutas de esta pieza (lista blanca): el API valida dueño, rol, perfil (técnico) y módulo.
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED: ((p: string[]) => boolean)[] = [
  (p) => p[0] === 'customers' && p.length === 3 && GUID.test(p[1]) && p[2] === 'sites',
  (p) => p[0] === 'customer-sites' && p.length === 2 && GUID.test(p[1]),
  (p) => p[0] === 'assets' && (p.length === 1 || (p.length === 2 && GUID.test(p[1])) || (p.length === 3 && GUID.test(p[1]) && p[2] === 'notes')),
  (p) => p[0] === 'inventory-items' && p.length === 3 && GUID.test(p[1]) && p[2] === 'equipment',
  (p) => p[0] === 'quality-plans' && (p.length === 1 || (p.length === 2 && GUID.test(p[1])) || (p.length === 3 && GUID.test(p[1]) && p[2] === 'parameters')),
  (p) => p[0] === 'quality-inspections' && (p.length === 1 || (p.length === 2 && GUID.test(p[1]))),
  (p) => p[0] === 'work-orders' && (p.length === 1 || (p.length === 2 && (['mine', 'parts', 'settings'].includes(p[1]) || GUID.test(p[1])))
    || (p.length === 3 && GUID.test(p[1]) && ['start', 'complete', 'cancel'].includes(p[2]))),
  (p) => p[0] === 'asset-rentals' && (p.length === 1 || (p.length === 2 && (['unbilled', 'bill'].includes(p[1]) || GUID.test(p[1])))
    || (p.length === 3 && GUID.test(p[1]) && ['end', 'cancel'].includes(p[2]))),
  (p) => p[0] === 'equipment-demo' && p.length === 1,
  (p) => p[0] === 'equipment-import' && p.length === 1,
];

async function forward(req: NextRequest, { params }: Ctx, method: Method) {
  const { slug, path } = await params;
  if (!ALLOWED.some((ok) => ok(path))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const query = method === 'GET' ? req.nextUrl.search : '';
  const body = method === 'GET' || method === 'DELETE' ? undefined : await req.json().catch(() => ({}));
  // Rentar, devolver y usar piezas cambian la existencia que ve la tienda pública.
  const touchesStock = method !== 'GET' && (path[0] === 'asset-rentals' || path[0] === 'equipment-demo' || path[0] === 'equipment-import' || (path[0] === 'work-orders' && path[2] === 'complete'));
  return proxyAffiliate(slug, method, `${path.join('/')}${query}`, body, touchesStock);
}

export const GET = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'POST');
export const PUT = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PUT');
export const PATCH = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PATCH');
export const DELETE = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'DELETE');
