import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Proxy de la revisión de traducción (sin sesión; el token firmado es la llave):
//   /api/traduccion/{token}                         → /api/public/translation-review/{token}
//   /api/traduccion/{token}/chapters/{id}[/validate] → /api/public/translation-review/{token}/chapters/{id}[/validate]
async function forward(req: NextRequest, token: string, path: string[] | undefined) {
  const tail = path && path.length > 0 ? `/${path.map(encodeURIComponent).join('/')}` : '';
  const hasBody = req.method !== 'GET';
  const res = await fetch(`${API}/api/public/translation-review/${encodeURIComponent(token)}${tail}`, {
    method: req.method,
    headers: { 'Content-Type': 'application/json' },
    body: hasBody ? await req.text() : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => null);
  return NextResponse.json(data ?? {}, { status: res.status, headers: { 'Cache-Control': 'private, no-store' } });
}

type Ctx = { params: Promise<{ token: string; path?: string[] }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { token, path } = await params;
  return forward(req, token, path);
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { token, path } = await params;
  return forward(req, token, path);
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { token, path } = await params;
  return forward(req, token, path);
}
