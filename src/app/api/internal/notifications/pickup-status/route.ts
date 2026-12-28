import { NextRequest, NextResponse } from 'next/server';
import { sendPickupStatusEmail } from '@/lib/services/resend-service';

/**
 * Embarques: maalca-api llama aquí para mandar por correo un aviso de recogida (con fecha, en camino, recogida). El texto ya
 * viene en el idioma del suscriptor. Mismo secreto compartido que el resto de /internal/notifications.
 * Si el correo no salió responde 502: el API guarda el motivo en NotificationDelivery en vez de darlo por enviado.
 */
interface PickupStatusBody {
  code: string;
  subject: string;
  body: string;
  trackUrl: string;
  businessName: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  customerEmail: string;
  language?: 'es' | 'en';
}

export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  if ((request.headers.get('x-internal-secret') || '') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body: PickupStatusBody | null = await request.json().catch(() => null);
  if (!body?.customerEmail || !body.subject || !body.trackUrl || !body.businessName) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }
  const sent = await sendPickupStatusEmail(body);
  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
