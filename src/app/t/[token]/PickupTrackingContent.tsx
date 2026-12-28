'use client';

// Seguimiento de una recogida de Embarques. Lo abre también quien recibe en RD: el API no manda nombres, dirección ni
// teléfono, y aquí no se piden. Los pedidos siguen con TrackingContent, sin cambios.
import { useCallback, useEffect, useState } from 'react';
import { NotifyOptIn } from '@/components/public/pickup/NotifyOptIn';
import { panel, PickupShell } from '@/components/public/pickup/PickupShell';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDay, formatWindow, PAYMENT_LABELS } from '@/lib/embarques';
import { moneyFormat, type PickupTracking, type TrackingLine } from '@/lib/pickup-public';

const POLL_MS = 30_000;
const STEP_LABELS: Record<string, { es: string; en: string }> = {
  received: { es: 'Solicitud recibida', en: 'Request received' },
  scheduled: { es: 'Recogida con fecha', en: 'Pickup scheduled' },
  picked_up: { es: 'Recogido', en: 'Picked up' },
};

export function PickupTrackingContent({ token, initial }: { token: string; initial: PickupTracking }) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [t, setT] = useState(initial);
  // Las horas se pintan en la zona del visitante, que el servidor no conoce.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const finished = t.status === 'picked_up' && !t.receipt?.paymentPending || t.status === 'cancelled';
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/tracking/${encodeURIComponent(token)}`, { cache: 'no-store' });
      if (res.ok) setT(await res.json());
    } catch {
      /* sin red: se reintenta en el siguiente ciclo */
    }
  }, [token]);
  useEffect(() => {
    if (finished) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const id = setInterval(onVisible, POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [finished, refresh]);

  const money = moneyFormat(t.business.currency);
  const when = [t.date && formatDay(t.date, language), formatWindow(t.windowStart, t.windowEnd)].filter(Boolean).join(' · ');
  const zone = language === 'en' && t.destinationZoneEn ? t.destinationZoneEn : t.destinationZone;
  const current = t.steps.findIndex((s) => s.key === t.currentStep);
  const cancelled = t.status === 'cancelled';
  const skipped = t.status === 'skipped';

  const [headline, detail] = cancelled
    ? [getText('Solicitud cancelada', 'Request cancelled'), null]
    : t.status === 'picked_up'
      ? [getText('Recogimos tu envío', 'We picked up your shipment'), zone && getText(`Va hacia ${zone}.`, `It is going to ${zone}.`)]
      : skipped
        ? [getText('No pudimos recoger', "We couldn't pick it up"), getText('El negocio te dará una nueva fecha.', 'The business will give you a new date.')]
        : t.isNext
          ? [getText('Eres la próxima parada', "You're the next stop"), getText('Ten tu carga lista.', 'Have your cargo ready.')]
          : t.stopsBefore !== null
            ? [getText('Estamos en ruta', "We're on the road"), t.stopsBefore === 1 ? getText('Falta 1 parada antes de la tuya.', '1 stop before yours.') : getText(`Faltan ${t.stopsBefore} paradas antes de la tuya.`, `${t.stopsBefore} stops before yours.`)]
            : t.status === 'scheduled'
              ? [getText('Tu recogida tiene fecha', 'Your pickup is scheduled'), when]
              : [getText('Recibimos tu solicitud', 'We got your request'), when ? getText(`Pediste: ${when}. Te confirmamos la fecha.`, `You asked for: ${when}. We'll confirm the date.`) : getText('Te confirmamos la fecha pronto.', "We'll confirm the date soon.")];

  const list = (lines: TrackingLine[]) => (
    <ul className="mt-2 space-y-1 text-sm">
      {lines.map((l, i) => (
        <li key={i} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">{language === 'en' && l.descriptionEn ? l.descriptionEn : l.description}</span>
          <span className="shrink-0 font-semibold">× {l.quantity}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <PickupShell business={t.business}>
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <section className={panel} aria-live="polite">
          <p className="text-sm font-semibold text-[var(--eb-accent-text)]">{t.displayCode}</p>
          <h1 className="mt-1 text-2xl font-bold">{headline}</h1>
          {detail && <p className="mt-1 text-text-secondary">{detail}</p>}
          {!cancelled && (
            <ol className="mt-5">
              {t.steps.map((s, i) => {
                // Saltada: la fecha que tenía ya no vale, vuelve a quedar por confirmar.
                const done = i <= current && !(skipped && s.key === 'scheduled');
                return (
                  <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < t.steps.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${i < current ? 'bg-[var(--eb-accent)]' : 'bg-border'}`} />}
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${done ? 'bg-[var(--eb-accent)] text-[var(--eb-on-accent)]' : 'border border-border text-text-muted'}`}>{done ? '✓' : i + 1}</span>
                    <div>
                      <p className={done ? 'font-semibold' : 'text-text-muted'}>{STEP_LABELS[s.key]?.[language] ?? s.key}</p>
                      {done && s.at && mounted && (
                        <p className="text-sm text-text-secondary">{new Date(s.at).toLocaleString(language === 'en' ? 'en-US' : 'es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className={panel}>
          <h2 className="font-semibold">{getText('Lo que declaraste', 'What you declared')}</h2>
          {list(t.declared)}
          <p className="mt-3 flex justify-between border-t border-border pt-3 text-sm">
            <span>{getText('Estimado', 'Estimate')}</span>
            <span className="text-right"><strong>{money.format(t.estimatedTotal)}</strong>{t.needsQuote && <span className="block text-text-secondary">{getText('+ por cotizar', '+ to be quoted')}</span>}</span>
          </p>
          {zone && <p className="mt-1 flex justify-between text-sm"><span>{getText('Destino', 'Destination')}</span><strong>{zone}</strong></p>}
        </section>

        {t.receipt && (
          <section className={panel}>
            <h2 className="font-semibold">{getText('Lo que recogimos', 'What we picked up')}</h2>
            {list(t.receipt.lines)}
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
              {t.receipt.surcharge > 0 && <div className="flex justify-between"><dt>{getText('Recargo por pagar en RD', 'Surcharge for paying in the DR')}</dt><dd>{money.format(t.receipt.surcharge)}</dd></div>}
              <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{money.format(t.receipt.total + t.receipt.surcharge)}</dd></div>
              {t.receipt.paymentMethod && <div className="flex justify-between"><dt>{getText('Forma de pago', 'Payment')}</dt><dd>{PAYMENT_LABELS[t.receipt.paymentMethod]?.[language] ?? t.receipt.paymentMethod}</dd></div>}
            </dl>
            {t.receipt.paymentPending && <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">{getText('El negocio está confirmando tu pago.', 'The business is confirming your payment.')}</p>}
            {t.receipt.pieces.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-medium text-text-secondary">{getText('Códigos de tus bultos', 'Your package codes')}</h3>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {t.receipt.pieces.map((p) => <li key={p} className="rounded-lg border border-border px-2 py-1 font-mono text-sm">{p}</li>)}
                </ul>
              </>
            )}
          </section>
        )}

        {t.status !== 'picked_up' && !cancelled && <NotifyOptIn token={token} />}
      </main>
    </PickupShell>
  );
}
