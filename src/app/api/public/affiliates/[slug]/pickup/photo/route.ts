import { NextRequest, NextResponse } from 'next/server';
import { readCargoPhoto, uploadCargoPhoto } from '@/lib/embarques-storage';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Foto de "otra cosa" en la solicitud de recogida. Bucket privado: devuelve la ruta, no una URL. La ruta la da el API, que
// de paso confirma que el negocio existe y tiene Embarques.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const out = await readCargoPhoto(req);
  if ('error' in out) return NextResponse.json({ error: out.error }, { status: out.status });

  try {
    const res = await fetch(`${API}/api/public/affiliates/${encodeURIComponent(slug)}/pickup-requests/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: out.contentType }),
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ error: 'not_found' }, { status: res.status === 404 ? 404 : 502 });
    const { path } = (await res.json()) as { path: string };
    if (!(await uploadCargoPhoto(path, out.buffer, out.contentType))) return NextResponse.json({ error: 'upload_failed' }, { status: 502 });
    return NextResponse.json({ path });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}
