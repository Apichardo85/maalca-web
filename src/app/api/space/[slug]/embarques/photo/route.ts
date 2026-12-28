import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';
import { signEmbarquesPhoto } from '@/lib/embarques-storage';

type Ctx = { params: Promise<{ slug: string }> };

// Foto de una solicitud o comprobante de pago. Vive en un bucket privado: se comprueba que quien la pide es del negocio y
// que la ruta es de ese negocio, y se redirige a un enlace firmado que vence en minutos.
export async function GET(req: NextRequest, { params }: Ctx) {
  const { slug } = await params;
  const token = await getMaalcaApiToken();
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const url = await signEmbarquesPhoto(affiliate.id, req.nextUrl.searchParams.get('path') ?? '');
  if (!url) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'private, no-store' } });
}
