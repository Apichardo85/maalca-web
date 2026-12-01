'use client';
// src/components/public/creator/BuyPrint.tsx — "Comprar impreso" en la ficha pública de una obra (WorkView).
// Dirección → opciones de envío de Lulu con el total → pago en Stripe (cuenta de quien vende). Lulu imprime y envía.
import { useState } from 'react';
import { formatMoney, type Lang, type PrintQuoteOption, type ShippingAddress } from '@/lib/creator';
import { CW, FONT } from './theme';
import { buttonStyle, inputStyle, visuallyHidden } from './ReaderForms';

const COUNTRIES: { code: string; es: string; en: string }[] = [
  { code: 'US', es: 'Estados Unidos', en: 'United States' },
  { code: 'DO', es: 'República Dominicana', en: 'Dominican Republic' },
  { code: 'PR', es: 'Puerto Rico', en: 'Puerto Rico' },
  { code: 'CA', es: 'Canadá', en: 'Canada' },
  { code: 'MX', es: 'México', en: 'Mexico' },
  { code: 'ES', es: 'España', en: 'Spain' },
  { code: 'CO', es: 'Colombia', en: 'Colombia' },
  { code: 'GB', es: 'Reino Unido', en: 'United Kingdom' },
  { code: 'FR', es: 'Francia', en: 'France' },
  { code: 'DE', es: 'Alemania', en: 'Germany' },
  { code: 'IT', es: 'Italia', en: 'Italy' },
];

const LEVELS: Record<string, { es: string; en: string }> = {
  MAIL: { es: 'Correo (económico)', en: 'Mail (economy)' },
  PRIORITY_MAIL: { es: 'Correo prioritario', en: 'Priority mail' },
  GROUND_HD: { es: 'Terrestre a domicilio', en: 'Ground (home)' },
  GROUND: { es: 'Terrestre', en: 'Ground' },
  EXPEDITED: { es: 'Rápido', en: 'Expedited' },
  EXPRESS: { es: 'Exprés', en: 'Express' },
};

export function BuyPrint({ slug, workSlug, price, currency, lang, accent }: {
  slug: string;
  workSlug: string;
  price: number;
  currency: string;
  lang: Lang;
  accent: string;
}) {
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [qty, setQty] = useState(1);
  const [addr, setAddr] = useState<ShippingAddress>({ name: '', street1: '', street2: '', city: '', state: '', postcode: '', country: 'US', phone: '' });
  const [options, setOptions] = useState<PrintQuoteOption[] | null>(null);
  const [level, setLevel] = useState<string>('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<'idle' | 'quoting' | 'paying' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const label = `${t('Comprar impreso', 'Buy paperback')} · ${formatMoney(price, currency, lang)}`;
  const set = (k: keyof ShippingAddress, v: string) => { setAddr((a) => ({ ...a, [k]: v })); setOptions(null); };
  const needsState = ['US', 'CA', 'AU'].includes(addr.country);
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(lang === 'es' ? 'es-DO' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : null);

  async function quote(e: React.FormEvent) {
    e.preventDefault();
    setState('quoting');
    setMessage('');
    try {
      const res = await fetch('/api/public/print/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, workSlug, address: addr, quantity: qty }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) throw new Error(data?.error?.message ?? '');
      setOptions(data);
      setLevel(data[0]?.level ?? '');
      setState('idle');
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error && err.message ? err.message : t('No se pudo cotizar el envío.', 'Could not quote shipping.'));
    }
  }

  async function pay() {
    if (!level) return;
    setState('paying');
    setMessage('');
    try {
      const res = await fetch('/api/public/print/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, workSlug, name: addr.name, email: email.trim(), language: lang, address: addr, level, quantity: qty, website: trap }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.checkoutUrl) throw new Error(data?.error?.message ?? '');
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error && err.message ? err.message : t('No se pudo abrir el pago.', 'Could not open checkout.'));
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="cw-btn" style={{ background: CW.ink, color: CW.paper, border: 0, cursor: 'pointer' }}>
        {label}
      </button>
    );
  }

  const field = (id: string, k: keyof ShippingAddress, ph: string, opts: { required?: boolean; auto?: string; width?: number } = {}) => (
    <>
      <label htmlFor={id} style={visuallyHidden}>{ph}</label>
      <input id={id} placeholder={ph} required={opts.required} autoComplete={opts.auto} value={addr[k] ?? ''} onChange={(e) => set(k, e.target.value)}
        style={{ ...inputStyle('paper'), maxWidth: opts.width ?? 420 }} />
    </>
  );

  return (
    <form onSubmit={quote} style={{ flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: 10, padding: '18px 0 4px', borderTop: `1px solid ${CW.paperFaint}` }}>
      <span style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.paperFaint }}>{label}</span>
      <label htmlFor="cw-print-email" style={visuallyHidden}>{t('Correo', 'Email')}</label>
      <input id="cw-print-email" type="email" required autoComplete="email" placeholder={t('tu@correo.com', 'you@email.com')} value={email} onChange={(e) => setEmail(e.target.value)} style={{ ...inputStyle('paper'), maxWidth: 420 }} />
      {field('cw-print-name', 'name', t('Nombre de quien recibe', 'Recipient name'), { required: true, auto: 'name' })}
      {field('cw-print-street1', 'street1', t('Dirección', 'Street address'), { required: true, auto: 'address-line1' })}
      {field('cw-print-street2', 'street2', t('Apto., suite (opcional)', 'Apt., suite (optional)'), { auto: 'address-line2' })}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {field('cw-print-city', 'city', t('Ciudad', 'City'), { required: true, auto: 'address-level2', width: 200 })}
        {field('cw-print-state', 'state', needsState ? t('Estado (ej. NY)', 'State (e.g. NY)') : t('Provincia (opcional)', 'Province (optional)'), { required: needsState, auto: 'address-level1', width: 160 })}
        {field('cw-print-postcode', 'postcode', t('Código postal', 'ZIP / postcode'), { required: true, auto: 'postal-code', width: 140 })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <label htmlFor="cw-print-country" style={visuallyHidden}>{t('País', 'Country')}</label>
        <select id="cw-print-country" value={addr.country} onChange={(e) => set('country', e.target.value)} style={{ ...inputStyle('paper'), maxWidth: 240 }}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{t(c.es, c.en)}</option>)}
        </select>
        {field('cw-print-phone', 'phone', t('Teléfono (para la transportista)', 'Phone (for the carrier)'), { required: true, auto: 'tel', width: 220 })}
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, color: CW.paperText }}>
          {t('Ejemplares', 'Copies')}
          <input type="number" min={1} max={20} value={qty} onChange={(e) => { setQty(Math.min(20, Math.max(1, Number(e.target.value) || 1))); setOptions(null); }} style={{ ...inputStyle('paper'), width: 72 }} />
        </label>
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />

      {options === null ? (
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button type="submit" disabled={state === 'quoting'} style={{ ...buttonStyle(accent), opacity: state === 'quoting' ? 0.6 : 1 }}>
            {state === 'quoting' ? t('Cotizando…', 'Quoting…') : t('Ver envío y total', 'See shipping and total')}
          </button>
          <button type="button" onClick={() => setOpen(false)} style={{ background: 'none', border: 0, color: CW.paperFaint, font: `15px ${FONT.body}`, cursor: 'pointer' }}>{t('Cancelar', 'Cancel')}</button>
        </div>
      ) : (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ fontSize: 15, color: CW.paperText, marginBottom: 6 }}>{t('Envío', 'Shipping')}</legend>
          {options.map((o) => (
            <label key={o.level} style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 16, color: CW.ink, cursor: 'pointer' }}>
              <input type="radio" name="cw-print-level" value={o.level} checked={level === o.level} onChange={() => setLevel(o.level)} />
              <span>
                {LEVELS[o.level] ? t(LEVELS[o.level].es, LEVELS[o.level].en) : o.level} · {formatMoney(o.shippingUsd, currency, lang)}
                {o.minDeliveryDate && <span style={{ color: CW.paperFaint }}> · {t('llega', 'arrives')} {date(o.minDeliveryDate)}{o.maxDeliveryDate ? `–${date(o.maxDeliveryDate)}` : ''}</span>}
                <strong style={{ marginLeft: 8 }}>{t('Total', 'Total')} {formatMoney(o.totalUsd, currency, lang)}</strong>
              </span>
            </label>
          ))}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 6 }}>
            <button type="button" onClick={() => void pay()} disabled={state === 'paying' || !level || !email.trim()} style={{ ...buttonStyle(accent), opacity: state === 'paying' ? 0.6 : 1 }}>
              {state === 'paying' ? t('Abriendo el pago…', 'Opening checkout…') : t('Pagar', 'Pay')}
            </button>
            <button type="button" onClick={() => setOptions(null)} style={{ background: 'none', border: 0, color: CW.paperFaint, font: `15px ${FONT.body}`, cursor: 'pointer' }}>{t('Cambiar dirección', 'Change address')}</button>
          </div>
        </fieldset>
      )}
      <p style={{ margin: 0, fontSize: 14, color: CW.paperFaint }}>
        {t('Se imprime bajo demanda y se envía en unos días. Te avisamos por correo cuando vaya en camino, con el rastreo.',
          'Printed on demand and shipped in a few days. We email you when it is on its way, with tracking.')}
      </p>
      {state === 'error' && <p role="alert" style={{ margin: 0, fontSize: 15, color: CW.locked }}>{message}</p>}
    </form>
  );
}
