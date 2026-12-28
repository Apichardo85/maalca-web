import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

type Ctx = { params: Promise<{ slug: string }> };

// Estimado mientras el operador carga una solicitud. Es el mismo cálculo del formulario público, para que los dos digan
// el mismo número. Con la página sin publicar responde 404 y el formulario muestra el estimado al guardar.
export async function POST(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  if (!(await getMaalcaApiToken())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const res = await fetch(`${API}/api/public/affiliates/${encodeURIComponent(slug)}/pickup-estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: await req.text(),
    cache: 'no-store',
  });
  return NextResponse.json(await res.json().catch(() => ({})), { status: res.status });
}
