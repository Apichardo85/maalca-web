import { NextRequest, NextResponse } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; path: string[] }> };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// Rutas y flota (R1–R4): paradas con pedido u orden de servicio, tripulación, combustible, rentabilidad, habilidades,
// requisitos del cliente, inspección del vehículo, transportistas y envíos. Pasa tal cual a /api/affiliates/{id}/...
// Solo estas rutas (lista blanca) y con el método que cada una admite; el API valida dueño, rol, chofer y negocio.
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const g = (v: string | undefined) => !!v && GUID.test(v);
const RULES: { ok: (p: string[]) => boolean; methods: Method[] }[] = [
  { ok: (p) => p.length === 2 && p[0] === 'routes' && p[1] === 'unrouted', methods: ['GET'] },
  { ok: (p) => p.length === 3 && p[0] === 'routes' && g(p[1]) && p[2] === 'stops', methods: ['POST'] },
  { ok: (p) => p.length === 4 && p[0] === 'routes' && g(p[1]) && p[2] === 'stops' && g(p[3]), methods: ['DELETE'] },
  { ok: (p) => p.length === 3 && p[0] === 'routes' && g(p[1]) && p[2] === 'crew', methods: ['GET', 'PUT'] },
  { ok: (p) => p.length === 3 && p[0] === 'routes' && g(p[1]) && p[2] === 'crew-check', methods: ['GET'] },
  { ok: (p) => p.length === 3 && p[0] === 'routes' && g(p[1]) && p[2] === 'fuel', methods: ['GET', 'POST'] },
  { ok: (p) => p.length === 3 && p[0] === 'routes' && g(p[1]) && p[2] === 'inspection', methods: ['POST'] },
  { ok: (p) => p.length === 2 && p[0] === 'fleet' && (p[1] === 'fuel' || p[1] === 'profitability'), methods: ['GET'] },
  { ok: (p) => p.length === 3 && p[0] === 'vehicles' && g(p[1]) && p[2] === 'fuel', methods: ['POST'] },
  { ok: (p) => p.length === 2 && p[0] === 'fuel-entries' && g(p[1]), methods: ['DELETE'] },
  { ok: (p) => p.length === 1 && p[0] === 'skills', methods: ['GET', 'POST'] },
  { ok: (p) => p.length === 2 && p[0] === 'skills' && g(p[1]), methods: ['PUT'] },
  { ok: (p) => p.length === 3 && p[0] === 'team' && g(p[1]) && p[2] === 'skills', methods: ['GET', 'PUT'] },
  { ok: (p) => p.length === 3 && p[0] === 'customers' && g(p[1]) && p[2] === 'requirements', methods: ['GET', 'PUT'] },
  { ok: (p) => p.length === 1 && p[0] === 'carriers', methods: ['GET', 'POST'] },
  { ok: (p) => p.length === 2 && p[0] === 'carriers' && g(p[1]), methods: ['PUT'] },
  { ok: (p) => p.length === 1 && p[0] === 'shipments', methods: ['GET'] },
  { ok: (p) => p.length === 2 && p[0] === 'shipments' && g(p[1]), methods: ['PATCH'] },
  { ok: (p) => p.length === 3 && p[0] === 'orders' && g(p[1]) && p[2] === 'shipments', methods: ['GET', 'POST'] },
];

async function forward(req: NextRequest, { params }: Ctx, method: Method) {
  const { slug, path } = await params;
  if (!RULES.some((r) => r.ok(path) && r.methods.includes(method))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const query = method === 'GET' ? req.nextUrl.search : '';
  const body = method === 'GET' || method === 'DELETE' ? undefined : await req.json().catch(() => ({}));
  return proxyAffiliate(slug, method, `${path.join('/')}${query}`, body);
}

export const GET = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'POST');
export const PUT = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PUT');
export const PATCH = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PATCH');
export const DELETE = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'DELETE');
