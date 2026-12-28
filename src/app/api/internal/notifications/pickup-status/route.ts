import { NextRequest, NextResponse } from 'next/server';
import { sendPickupStatusEmail } from '@/lib/services/resend-service';

/**
 * Embarques: maalca-api (PickupNotificationSender) pide aquí el correo de seguimiento de una recogida. Mismo secreto que
 * los demás avisos internos. A diferencia de ellos, un correo que no salió responde 502: el API lo tiene en cola y lo
 * reintenta media hora; con un 200 lo daría por enviado y el cliente nunca se enteraría.
 */
interface PickupStatusBody {
  kind: string;
  code: string;
  subject: string;
  body: string;
  trackUrl: string;
  businessName: string;
  slug?: string | null;
  logoUrl?: string | null;
  brandColor?: string | null;
  customerEmail: string;
  language?: string | null;
}

export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) {
    return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  }

  const provided = request.headers.get('x-internal-secret') || '';
  if (provided !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: PickupStatusBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.businessName || !body.customerEmail || !body.subject || !body.body || !/^https?:\/\//.test(body.trackUrl ?? '')) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const { sent } = await sendPickupStatusEmail({
    businessName: body.businessName,
    brand: { name: body.businessName, logoUrl: body.logoUrl ?? null, color: body.brandColor ?? null },
    customerEmail: body.customerEmail,
    subject: body.subject,
    body: body.body,
    trackUrl: body.trackUrl,
    language: body.language === 'en' ? 'en' : 'es',
  });

  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
