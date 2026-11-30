import { NextRequest, NextResponse } from 'next/server';
import { sendImprintInviteEmail } from '@/lib/services/reader-mail';

/**
 * maalca-api (ReaderMailer.SendImprintInviteAsync) llama acá cuando un sello invita por correo a un autor que
 * quizá no tiene espacio todavía. Bilingüe en el mismo correo: no sabemos el idioma de quien lo recibe.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  if ((request.headers.get('x-internal-secret') || '') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body?.email || !body?.url || !body?.author?.name) return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });

  const sent = await sendImprintInviteEmail({
    url: String(body.url),
    email: String(body.email),
    name: body.name ?? null,
    imprint: { name: String(body.author.name), slug: String(body.author.slug ?? ''), logoUrl: body.author.logoUrl ?? null, color: body.author.color ?? null, replyTo: body.author.replyTo ?? null },
  });
  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
