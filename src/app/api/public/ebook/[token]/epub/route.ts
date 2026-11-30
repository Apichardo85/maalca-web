import { NextRequest, NextResponse } from 'next/server';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Descargar el EPUB de una compra (enlace firmado del correo o de la página de la compra). El archivo pasa tal
// cual, con su nombre; un error del API vuelve como JSON.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const lang = req.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'es';
  const apiRes = await fetch(`${API}/api/public/ebook-purchases/${encodeURIComponent(token)}/epub?lang=${lang}`, { cache: 'no-store' });
  const type = apiRes.headers.get('content-type') ?? '';
  if (apiRes.ok && !type.includes('json')) {
    const headers = new Headers({ 'Content-Type': type || 'application/epub+zip', 'Cache-Control': 'private, no-store' });
    const disposition = apiRes.headers.get('content-disposition');
    if (disposition) headers.set('Content-Disposition', disposition);
    return new NextResponse(apiRes.body, { status: 200, headers });
  }
  const data = await apiRes.json().catch(() => null);
  return NextResponse.json(data ?? { error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: apiRes.ok ? 500 : apiRes.status });
}
