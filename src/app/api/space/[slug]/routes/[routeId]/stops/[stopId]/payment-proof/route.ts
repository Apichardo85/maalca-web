import { NextRequest, NextResponse } from 'next/server';
import { getMaalcaApiToken, resolveAffiliateIdBySlug } from '@/lib/api-auth';
import { readCargoPhoto, uploadCargoPhoto } from '@/lib/embarques-storage';

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

const fail = (status: number, message: string) => NextResponse.json({ error: { code: 'PHOTO', message } }, { status });

// Foto del comprobante de Zelle o Cash App. Bucket privado: devuelve la ruta, no una URL. El API da la ruta y comprueba que
// la parada sea de una ruta de este conductor.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string; routeId: string; stopId: string }> }) {
  const { slug, routeId, stopId } = await params;
  const token = await getMaalcaApiToken();
  if (!token) return fail(401, 'Tu sesión venció. Entra de nuevo.');
  const affiliate = await resolveAffiliateIdBySlug(slug, token);
  if (!affiliate) return fail(404, 'No se encontró el negocio.');

  const photo = await readCargoPhoto(req);
  if ('error' in photo) return fail(photo.status, 'La foto del comprobante no es válida o pesa demasiado. Toma otra.');

  try {
    const res = await fetch(`${API}/api/affiliates/${affiliate.id}/routes/${routeId}/stops/${stopId}/payment-proof`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Affiliate-Id': affiliate.id, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: photo.contentType }),
      cache: 'no-store',
    });
    if (!res.ok) return fail(res.status, 'No se pudo guardar la foto en esta parada.');
    const { path } = (await res.json()) as { path: string };
    if (!(await uploadCargoPhoto(path, photo.buffer, photo.contentType))) return fail(502, 'No se pudo guardar la foto. Escribe la referencia del pago.');
    return NextResponse.json({ path });
  } catch {
    return fail(502, 'No se pudo guardar la foto. Escribe la referencia del pago.');
  }
}
