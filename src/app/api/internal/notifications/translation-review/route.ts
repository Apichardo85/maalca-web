import { NextRequest, NextResponse } from 'next/server';
import { sendTranslationReviewEmail } from '@/lib/services/reader-mail';

/**
 * maalca-api (ReaderMailer.SendTranslationReviewAsync) llama acá cuando un autor asigna una revisora a la
 * traducción de una obra. El enlace es firmado y solo abre esa obra.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.INTERNAL_NOTIFICATIONS_SECRET || '';
  if (!secret) return NextResponse.json({ error: 'INTERNAL_NOTIFICATIONS_SECRET not configured' }, { status: 503 });
  if ((request.headers.get('x-internal-secret') || '') !== secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body?.email || !body?.url || !body?.name || !body?.workTitle || !body?.author?.name) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const sent = await sendTranslationReviewEmail({
    url: String(body.url),
    email: String(body.email),
    name: String(body.name),
    workTitle: String(body.workTitle),
    author: { name: String(body.author.name), slug: String(body.author.slug ?? ''), logoUrl: body.author.logoUrl ?? null, color: body.author.color ?? null, replyTo: body.author.replyTo ?? null },
  });
  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
