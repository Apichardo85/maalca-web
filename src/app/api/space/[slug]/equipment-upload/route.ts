import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';

// Fotos, firma y certificados de órdenes de servicio e inspecciones (Equipos). Mismo patrón que
// water-quality/upload-certificate: Supabase Storage, bucket 'affiliate-media'. La firma llega como PNG del lienzo;
// se guarda la imagen y el API solo recibe su URL https (nunca HTML).
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const EXT_BY_TYPE: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_SIZE = 8 * 1024 * 1024;

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { slug } = await params;
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'invalid_form_data' }, { status: 400 });
  }
  const file = formData.get('file') as File | null;
  if (!file) return NextResponse.json({ error: 'no_file' }, { status: 400 });
  if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: 'Solo se permiten PDF, JPEG, PNG o WebP.' }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ error: 'El archivo no puede superar 8MB.' }, { status: 400 });

  const path = `${affiliate.id}/equipment/${Date.now()}-${crypto.randomUUID()}.${EXT_BY_TYPE[file.type] ?? 'bin'}`;
  const supabase = supabaseAdmin();
  const { error } = await supabase.storage.from('affiliate-media').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { data: { publicUrl } } = supabase.storage.from('affiliate-media').getPublicUrl(path);
  return NextResponse.json({ url: publicUrl, name: file.name });
}
