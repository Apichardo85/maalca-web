import { NextRequest, NextResponse } from 'next/server';
import { proxyAffiliate } from '@/lib/affiliate-proxy';

type Ctx = { params: Promise<{ slug: string; path: string[] }> };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

// Todo /embarques/* del API (zonas, tarifas, ajustes y solicitudes) pasa igual: el API valida el módulo y el rol.
const RESOURCES = ['zones', 'cargo-rates', 'settings', 'pickup-requests'];
const SEGMENT = /^[a-z0-9-]+$/i;

async function forward(req: NextRequest, { params }: Ctx, method: Method) {
  const { slug, path } = await params;
  if (!RESOURCES.includes(path[0]) || !path.every((p) => SEGMENT.test(p))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const query = method === 'GET' ? req.nextUrl.search : '';
  const body = method === 'GET' || method === 'DELETE' ? undefined : await req.json().catch(() => ({}));
  return proxyAffiliate(slug, method, `embarques/${path.join('/')}${query}`, body);
}

export const GET = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'POST');
export const PUT = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PUT');
export const PATCH = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'PATCH');
export const DELETE = (req: NextRequest, ctx: Ctx) => forward(req, ctx, 'DELETE');
