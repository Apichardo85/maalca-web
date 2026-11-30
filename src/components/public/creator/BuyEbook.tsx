'use client';
// src/components/public/creator/BuyEbook.tsx — "Comprar EPUB" en la ficha pública de una obra (WorkView).
// Nombre (va en el ejemplar) y correo (ahí llega el enlace) → checkout de Stripe en la cuenta de quien vende.
import { useState } from 'react';
import { formatMoney, type Lang } from '@/lib/creator';
import { CW, FONT } from './theme';
import { buttonStyle, inputStyle, visuallyHidden } from './ReaderForms';

export function BuyEbook({ slug, workSlug, price, currency, lang, accent }: {
  slug: string;
  workSlug: string;
  price: number;
  currency: string;
  lang: Lang;
  accent: string;
}) {
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const label = `${t('Comprar EPUB', 'Buy EPUB')} · ${formatMoney(price, currency, lang)}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setState('sending');
    try {
      const res = await fetch('/api/public/ebook/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, workSlug, name: name.trim() || null, email: email.trim(), language: lang, website: trap }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.checkoutUrl) throw new Error(data?.error?.message ?? '');
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error && err.message ? err.message : t('No se pudo abrir el pago. Intenta de nuevo.', 'Could not open checkout. Try again.'));
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="cw-btn" style={{ background: CW.ink, color: CW.paper, border: 0, cursor: 'pointer' }}>
        {label}
      </button>
    );
  }

  return (
    <form onSubmit={submit} style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 12, padding: '18px 0 4px', borderTop: `1px solid ${CW.paperFaint}` }}>
      <span style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.paperFaint }}>{label}</span>
      <label htmlFor="cw-buy-name" style={visuallyHidden}>{t('Nombre', 'Name')}</label>
      <input id="cw-buy-name" autoComplete="name" placeholder={t('Tu nombre (va en tu ejemplar)', 'Your name (goes in your copy)')} value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle('paper'), maxWidth: 420 }} />
      <label htmlFor="cw-buy-email" style={visuallyHidden}>{t('Correo electrónico', 'Email address')}</label>
      <input id="cw-buy-email" type="email" required autoComplete="email" placeholder={t('tu@correo.com', 'you@email.com')} value={email} onChange={(e) => setEmail(e.target.value)} style={{ ...inputStyle('paper'), maxWidth: 420 }} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <button type="submit" disabled={state === 'sending'} style={{ ...buttonStyle(accent), opacity: state === 'sending' ? 0.6 : 1 }}>
          {state === 'sending' ? t('Abriendo el pago…', 'Opening checkout…') : t('Pagar', 'Pay')}
        </button>
        <button type="button" onClick={() => setOpen(false)} style={{ background: 'none', border: 0, color: CW.paperFaint, font: `15px ${FONT.body}`, cursor: 'pointer' }}>
          {t('Cancelar', 'Cancel')}
        </button>
      </div>
      <p style={{ margin: 0, fontSize: 14, color: CW.paperFaint }}>
        {t('Pagas con tarjeta en Stripe. El enlace de descarga llega a tu correo y sirve para Kindle, Apple Books, Kobo o cualquier lector de EPUB.',
          'You pay by card on Stripe. The download link arrives by email and works with Kindle, Apple Books, Kobo or any EPUB reader.')}
      </p>
      {state === 'error' && <p role="alert" style={{ margin: 0, fontSize: 15, color: CW.locked }}>{message}</p>}
    </form>
  );
}
