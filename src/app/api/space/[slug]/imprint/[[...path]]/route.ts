import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Proxy del sello editorial (ver WorkEndpoints.cs, sección "Sello editorial"):
//   /api/space/{slug}/imprint/authors/**    → /api/affiliates/{id}/imprint/authors/**   (lado del sello)
//   /api/space/{slug}/imprint/works         → /api/affiliates/{id}/imprint/works        (lado del sello)
//   /api/space/{slug}/imprint/contracts/**  → /api/affiliates/{id}/imprint-contracts/** (lado del autor)
//   /api/space/{slug}/imprint/options       → /api/affiliates/{id}/imprint-options      (sellos para la ficha)
//   /api/space/{slug}/imprint/profile       → /api/affiliates/{id}/literary-profile     (página de autor o sello)
//   /api/space/{slug}/imprint/collections/** y /imprint/works/{id}/collection → /imprint/... (lado del sello)
//   /api/space/{slug}/imprint/invitations/** y /imprint/royalties/**              → /imprint/... (lado del sello)
//   /api/space/{slug}/imprint/contract-template y /imprint/authors/{id}/document  → /imprint/... (contrato, sello)
//   /api/space/{slug}/imprint/contracts/{id}/document y .../sign                  → /imprint-contracts/... (autor)
// El API decide quién puede qué; aquí solo se resuelve el negocio y se reenvía.
function target(path: string[]): string {
  const [head, ...rest] = path;
  const tail = rest.length > 0 ? `/${rest.map(encodeURIComponent).join('/')}` : '';
  if (head === 'contracts') return `/imprint-contracts${tail}`;
  if (head === 'options') return '/imprint-options';
  if (head === 'profile') return '/literary-profile';
  return `/imprint/${path.map(encodeURIComponent).join('/')}`;
}

async function forward(req: NextRequest, slug: string, path: string[] | undefined) {
  if (!path || path.length === 0) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const hasBody = req.method !== 'GET' && req.method !== 'DELETE';
  // La query (?from=&to= de regalías) pasa tal cual.
  const apiRes = await fetch(`${API}/api/affiliates/${affiliate.id}${target(path)}${req.nextUrl.search}`, {
    method: req.method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Affiliate-Id': affiliate.id,
      // Para la firma del contrato de edición: IP y navegador de quien firma (no los de este servidor).
      'X-Forwarded-For': req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? '',
      'X-Client-User-Agent': req.headers.get('user-agent') ?? '',
    },
    body: hasBody ? await req.text() : undefined,
    cache: 'no-store',
  });
  if (apiRes.status === 204) return new NextResponse(null, { status: 204 });
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: apiRes.status });
}

type Ctx = { params: Promise<{ slug: string; path?: string[] }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug, path } = await params;
  return forward(req, slug, path);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug, path } = await params;
  return forward(req, slug, path);
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { slug, path } = await params;
  return forward(req, slug, path);
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { slug, path } = await params;
  return forward(req, slug, path);
}
