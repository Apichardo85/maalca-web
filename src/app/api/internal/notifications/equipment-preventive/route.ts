import { NextRequest, NextResponse } from 'next/server';
import { sendEquipmentPreventiveEmail, type EquipmentPreventiveLine } from '@/lib/services/resend-service';

/**
 * maalca-api (EquipmentMaintenanceNotifier) llama acá cuando el ciclo diario crea órdenes preventivas de un negocio.
 * Mismo secreto compartido que el resto de /api/internal/notifications/*. 502 si el correo no salió.
 */
interface Body {
  to: string;
  businessName: string;
  slug?: string | null;
  language?: 'es' | 'en';
  lines: EquipmentPreventiveLine[];
}

export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  if ((request.headers.get('x-internal-secret') || '') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: Body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!body.to || !body.businessName || !Array.isArray(body.lines) || body.lines.length === 0) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }
  const sent = await sendEquipmentPreventiveEmail({ ...body, lines: body.lines.slice(0, 200) });
  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
