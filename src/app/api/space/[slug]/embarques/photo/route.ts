import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { CARGO_BUCKET, isCargoPhotoOf } from '@/lib/embarques-storage';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

// Abre una foto privada de Embarques (lo que mandó el cliente o el comprobante de un pago): solo dueño o gerente de ESE
// negocio. El bucket es privado, así que se redirige a una URL firmada de 5 minutos.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { slug } = await params;
  const path = req.nextUrl.searchParams.get('path') ?? '';

  const res = await fetch(`${API}/api/space/${encodeURIComponent(slug)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const { business, role } = await res.json();
  if (role !== 'Owner' && role !== 'Manager') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!isCargoPhotoOf(business.id, path)) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const { data, error } = await supabaseAdmin().storage.from(CARGO_BUCKET).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
