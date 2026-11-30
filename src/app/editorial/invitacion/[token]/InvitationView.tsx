'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { IMPRINT_RIGHTS, type PublicImprintInvitation } from '@/lib/creator';

interface Space { slug: string; name: string }

export function InvitationView({ token, invitation, spaces }: { token: string; invitation: PublicImprintInvitation; spaces: Space[] | null }) {
  const { language } = useSimpleLanguage();
  const es = language !== 'en';
  const t = (a: string, b: string) => (es ? a : b);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const here = `/editorial/invitacion/${encodeURIComponent(token)}`;
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(es ? 'es-DO' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null);
  const rights = invitation.rights.map((r) => {
    const x = IMPRINT_RIGHTS.find((i) => i.value === r);
    return x ? (es ? x.es : x.en) : r;
  });

  async function claim(slug: string) {
    setBusy(slug);
    setError(null);
    try {
      const res = await fetch(`/api/space/${slug}/imprint/contracts/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? '');
      router.push(`/space/${slug}/works`);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t('No se pudo. Intenta de nuevo.', 'That did not work. Try again.'));
      setBusy(null);
    }
  }

  return (
    <section className="py-16 md:py-24 bg-stone-50 dark:bg-stone-950">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <p className="text-sm font-medium text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-4">{t('Invitación', 'Invitation')}</p>
        <h1 className="font-serif text-3xl md:text-4xl font-bold text-stone-900 dark:text-stone-100 mb-4">
          {invitation.invitedName ? t(`${invitation.invitedName}, `, `${invitation.invitedName}, `) : ''}
          {t(`${invitation.imprintName} te invita a publicar con su sello`, `${invitation.imprintName} invites you to publish with its imprint`)}
        </h1>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-3 text-stone-700 dark:text-stone-300">
          <p><span className="text-stone-500">{t('Regalías ebook', 'Ebook royalties')}:</span> <strong>{invitation.royaltyEbookPercent}%</strong> · <span className="text-stone-500">{t('impreso', 'print')}:</span> <strong>{invitation.royaltyPrintPercent}%</strong> <span className="text-sm text-stone-500">({t('para ti', 'to you')})</span></p>
          <p><span className="text-stone-500">{t('Derechos', 'Rights')}:</span> {rights.join(', ')}</p>
          <p>
            <span className="text-stone-500">{t('Vigencia', 'Term')}:</span>{' '}
            {date(invitation.startsOn) ?? t('desde que aceptes', 'from acceptance')} — {date(invitation.endsOn) ?? t('sin fecha de fin', 'open-ended')}
          </p>
          {invitation.notes && <p className="whitespace-pre-line border-t border-stone-200 dark:border-stone-800 pt-3">{invitation.notes}</p>}
        </div>

        <div className="mt-8 space-y-4">
          {invitation.status === 'revoked' && (
            <p className="text-stone-600 dark:text-stone-400">{t('El sello retiró esta invitación.', 'The imprint withdrew this invitation.')}</p>
          )}

          {invitation.status === 'claimed' && (
            <p className="text-stone-600 dark:text-stone-400">
              {t('Esta invitación ya se usó. ', 'This invitation was already used. ')}
              {invitation.claimedAuthorSlug && (
                <Link className="font-semibold text-amber-700 dark:text-amber-400 underline" href={`/space/${invitation.claimedAuthorSlug}/works`}>
                  {t('Ir a mis obras', 'Go to my works')}
                </Link>
              )}
            </p>
          )}

          {invitation.status === 'pending' && spaces === null && (
            <>
              <p className="text-stone-600 dark:text-stone-400">
                {t('Para aceptar, entra a MaalCa (o crea tu cuenta con Google). Vuelves a esta página al terminar.',
                  'To accept, sign in to MaalCa (or create your account with Google). You come back to this page when done.')}
              </p>
              <Link href={`/login?redirect=${encodeURIComponent(here)}`} className="inline-block rounded-full bg-amber-600 px-6 py-3 font-semibold text-white hover:bg-amber-700">
                {t('Entrar o crear cuenta', 'Sign in or create account')}
              </Link>
            </>
          )}

          {invitation.status === 'pending' && spaces !== null && (
            <>
              {spaces.length > 0 && (
                <div className="space-y-2">
                  <p className="text-stone-600 dark:text-stone-400">{t('Acepta con tu espacio de autor:', 'Accept with your author space:')}</p>
                  {spaces.map((s) => (
                    <button key={s.slug} type="button" disabled={busy !== null} onClick={() => void claim(s.slug)}
                      className="mr-2 rounded-full bg-amber-600 px-6 py-3 font-semibold text-white hover:bg-amber-700 disabled:opacity-50">
                      {busy === s.slug ? t('Un momento…', 'One moment…') : t(`Usar ${s.name}`, `Use ${s.name}`)}
                    </button>
                  ))}
                </div>
              )}
              <div>
                <Link href={`/onboarding?invite=${encodeURIComponent(token)}`}
                  className={spaces.length > 0
                    ? 'text-sm font-semibold text-amber-700 dark:text-amber-400 underline'
                    : 'inline-block rounded-full bg-amber-600 px-6 py-3 font-semibold text-white hover:bg-amber-700'}>
                  {spaces.length > 0 ? t('O crear otro espacio de autor', 'Or create another author space') : t('Crear mi espacio de autor', 'Create my author space')}
                </Link>
              </div>
              <p className="text-sm text-stone-500">
                {t('Después aceptas o rechazas los términos en tu panel, en Obras. Nada se firma hasta que aceptes.',
                  'Then you accept or decline the terms in your panel, under Works. Nothing is binding until you accept.')}
              </p>
            </>
          )}

          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        </div>
      </div>
    </section>
  );
}
