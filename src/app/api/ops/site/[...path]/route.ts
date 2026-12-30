import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { SITE_CACHE_TAG } from '@/lib/platform-site';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Proxy del contenido de la home nueva (/ops/sitio → maalca-api /api/ops/site/*). Solo pasan las
// colecciones conocidas; los permisos (admin de plataforma, Owner para borrar o publicar) los decide
// el API. Cada escritura que sale bien invalida la caché 'site' de la home, así el cambio se ve
// en la página enseguida, sin desplegar.
const ALLOWED = new Set(['media', 'business-types', 'features', 'faqs', 'sections', 'preview', 'demo-affiliates', 'demo-spaces']);
const SEGMENT = /^[A-Za-z0-9-]{1,64}$/;

async function forward(req: NextRequest, params: Promise<{ path: string[] }>, method: string) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { path } = await params;
  if (!path?.length || path.length > 2 || !ALLOWED.has(path[0]) || !path.every((p) => SEGMENT.test(p))) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const search = req.nextUrl.search;
  const init: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
  };
  if (method === 'POST' || method === 'PUT') init.body = JSON.stringify(await req.json().catch(() => ({})));

  const apiRes = await fetch(`${API}/api/ops/site/${path.join('/')}${search}`, init);
  if (method !== 'GET' && apiRes.ok) revalidateTag(SITE_CACHE_TAG);
  if (apiRes.status === 204) return new NextResponse(null, { status: 204 });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

type Ctx = { params: Promise<{ path: string[] }> };
export const GET = (req: NextRequest, { params }: Ctx) => forward(req, params, 'GET');
export const POST = (req: NextRequest, { params }: Ctx) => forward(req, params, 'POST');
export const PUT = (req: NextRequest, { params }: Ctx) => forward(req, params, 'PUT');
export const DELETE = (req: NextRequest, { params }: Ctx) => forward(req, params, 'DELETE');
