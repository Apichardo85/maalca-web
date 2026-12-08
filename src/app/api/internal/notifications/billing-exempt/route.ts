import { NextRequest, NextResponse } from 'next/server';
import { sendBillingExemptEmail } from '@/lib/services/resend-service';

/**
 * Mismo patrón que store-account-approved: maalca-api (BillingExemptNotifier) llama acá cuando MaalCa
 * exonera el cobro de un negocio desde /ops. Protegido por el secreto compartido.
 */
interface BillingExemptBody {
  businessName: string;
  slug?: string | null;
  language?: string | null;
  reason?: string | null;
  planName?: string | null;
  emails?: string[];
}

export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) {
    return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  }
  if ((request.headers.get('x-internal-secret') || '') !== secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: BillingExemptBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const emails = (body.emails ?? []).filter((e) => typeof e === 'string' && e.includes('@'));
  if (!body.businessName || emails.length === 0) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const sent = await sendBillingExemptEmail({
    businessName: body.businessName,
    slug: body.slug ?? null,
    emails,
    reason: body.reason === 'Courtesy' ? 'Courtesy' : 'Community',
    planName: body.planName || 'Growth',
    language: body.language === 'en' ? 'en' : 'es',
  });

  return NextResponse.json(sent);
}
