'use client';

// src/app/space/[slug]/works/AuthorRoyalties.tsx
// Lo que el autor lleva ganado con cada sello: regalías devengadas, pagadas y saldo (solo lectura; lo carga el sello).
// No se muestra si el autor no tiene contratos con sellos o todavía no hay ventas ni pagos.
import { useEffect, useState } from 'react';
import { SALE_CHANNELS, SALE_FORMATS, formatAmount, type AuthorDirectShare, type RoyaltyStatement } from '@/lib/creator';

export function AuthorRoyalties({ slug, getText, lang }: { slug: string; getText: (es: string, en: string) => string; lang: 'es' | 'en' }) {
  const [items, setItems] = useState<RoyaltyStatement[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [shares, setShares] = useState<AuthorDirectShare[]>([]);

  useEffect(() => {
    // Ventas directas con reparto al momento: lo que llegó a la cuenta de Stripe del autor.
    fetch(`/api/space/${slug}/imprint/contracts/direct-shares`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setShares(Array.isArray(d) ? d : []))
      .catch(() => setShares([]));
  }, [slug]);

  useEffect(() => {
    fetch(`/api/space/${slug}/imprint/contracts/royalties`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => setItems(Array.isArray(d) ? d : []))
      .catch(() => setItems([]));
  }, [slug]);

  const visible = (items ?? []).filter((s) => s.lines.length > 0 || s.payments.length > 0 || s.balance !== 0);
  if (visible.length === 0 && shares.length === 0) return null;
  const money = (n: number, c: string) => formatAmount(n, c, lang);
  const label = (list: { value: string; es: string; en: string }[], v: string) => {
    const x = list.find((i) => i.value === v);
    return x ? getText(x.es, x.en) : v;
  };

  return (
    <section className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
      <h2 className="text-base font-bold">{getText('Mis regalías', 'My royalties')}</h2>
      <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
        {getText('Lo que llevas ganado con cada sello (todo el historial). Las ventas y los pagos los registra el sello.',
          'What you have earned with each imprint (full history). The imprint records sales and payments.')}
      </p>
      <ul className="mt-3 divide-y divide-gray-100 dark:divide-neutral-800">
        {visible.map((s) => {
          const key = `${s.imprintId}-${s.currency}`;
          return (
            <li key={key} className="py-2 text-sm">
              <button type="button" className="flex w-full flex-wrap items-baseline justify-between gap-2 text-left" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                <span className="font-medium">{s.imprintName}</span>
                <span>
                  {getText('ganado', 'earned')} {money(s.accrued, s.currency)} · {getText('pagado', 'paid')} {money(s.paid, s.currency)} ·{' '}
                  <b>{getText('por cobrar', 'owed')} {money(s.balance, s.currency)}</b>
                </span>
              </button>
              {open === key && (
                <ul className="mt-2 space-y-1 text-xs text-gray-600 dark:text-neutral-300">
                  {s.lines.map((l) => (
                    <li key={`${l.workId}-${l.channel}-${l.format}`}>
                      {l.workTitle} · {label(SALE_FORMATS, l.format)} · {label(SALE_CHANNELS, l.channel)}: {l.quantity} {getText('unid.', 'units')} · {l.ratePercent}% = <b>{money(l.royalty, s.currency)}</b>
                    </li>
                  ))}
                  {s.payments.map((p) => (
                    <li key={p.id}>{getText('Pago', 'Payment')} {new Date(p.paidAt).toLocaleDateString(lang === 'es' ? 'es-DO' : 'en-US', { timeZone: 'UTC' })}: {money(p.amount, p.currency)}{p.method ? ` · ${p.method}` : ''}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      {shares.length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-3 dark:border-neutral-800">
          <h3 className="text-sm font-semibold">{getText('Ventas directas: tu parte al momento', 'Direct sales: your share, instantly')}</h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
            {getText('Cuando se vende tu obra en la página del sello, tu parte se transfiere sola a tu cuenta de Stripe; Stripe la deposita en tu banco según tu calendario de pagos.',
              'When your book sells on the imprint’s page, your share is transferred to your Stripe account automatically; Stripe deposits it in your bank on your payout schedule.')}
          </p>
          <ul className="mt-2 divide-y divide-gray-100 text-sm dark:divide-neutral-800">
            {shares.map((x) => (
              <li key={x.purchaseId} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{x.workTitle}</span>
                  <span className="text-xs text-gray-500 dark:text-neutral-400"> · {label(SALE_FORMATS, x.format)} · {x.imprintName}{x.paidAt ? ` · ${new Date(x.paidAt).toLocaleDateString(lang === 'es' ? 'es-DO' : 'en-US')}` : ''}</span>
                </span>
                <span className="text-right">
                  <b>{money(x.amount, 'USD')}</b>
                  <span className="text-xs text-gray-500 dark:text-neutral-400">
                    {x.percent != null && x.net != null ? ` (${x.percent}% ${getText('de', 'of')} ${money(x.net, 'USD')})` : ''}
                    {' · '}
                    {x.status === 'sent' ? getText('transferida', 'transferred')
                      : x.status === 'reversed' ? getText('revertida (reembolso)', 'reversed (refund)')
                      : x.status === 'failed' ? getText('no se pudo transferir: te la paga el sello', 'transfer failed: the imprint pays it')
                      : getText('en proceso', 'in progress')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
