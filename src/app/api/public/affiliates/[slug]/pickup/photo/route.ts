import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { optimizeImage } from '@/lib/optimize-image';
import { CARGO_PHOTO_TYPES, uploadCargoPhoto } from '@/lib/embarques-storage';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';
const MAX_BYTES = 4 * 1024 * 1024;

// Foto de "otra cosa" en la solicitud de recogida. Bucket privado: devuelve la ruta, no una URL. La ruta la da el API, que
// de paso confirma que el negocio existe y tiene Embarques.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'no_file' }, { status: 400 });
  if (!CARGO_PHOTO_TYPES.includes(file.type)) return NextResponse.json({ error: 'bad_type' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'too_large' }, { status: 413 });

  const raw = Buffer.from(await file.arrayBuffer());
  // El tipo lo declara quien sube: se comprueba que de verdad sea una imagen antes de guardarla.
  try {
    await sharp(raw).metadata();
  } catch {
    return NextResponse.json({ error: 'bad_type' }, { status: 400 });
  }
  const out = await optimizeImage(raw, file.type);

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
