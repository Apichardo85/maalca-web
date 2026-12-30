import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// URL firmada para subir un medio de la home nueva directo al bucket platform-media de Supabase.
// El archivo no pasa por Next (Vercel corta los cuerpos de ~4.5 MB), así un video de 60 a 90 s cabe.
// Devuelve la URL pública que luego se registra en Medios (POST /api/ops/site/media), y es el API
// quien valida que la URL sea de este bucket.
const BUCKET = 'platform-media';
const TYPES: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
};
const MAX_BYTES = 200 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Solo personal de plataforma: el API lo decide.
  const gate = await fetch(`${API}/api/ops/site/media`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!gate.ok) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { contentType?: string; size?: number } | null;
  const ext = body?.contentType ? TYPES[body.contentType] : undefined;
  if (!ext) return NextResponse.json({ error: 'Formato no admitido. Usa MP4, WebM, JPEG, PNG o WebP.' }, { status: 400 });
  if (typeof body?.size !== 'number' || body.size <= 0 || body.size > MAX_BYTES) {
    return NextResponse.json({ error: 'El archivo debe pesar menos de 200 MB.' }, { status: 400 });
  }

  const path = `home/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const supabase = supabaseAdmin();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    return NextResponse.json(
      { error: `No se pudo preparar la subida. Revisa que exista el bucket público ${BUCKET} en Supabase.` },
      { status: 500 },
    );
  }
  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ path, token: data.token, signedUrl: data.signedUrl, publicUrl: pub.publicUrl });
}
