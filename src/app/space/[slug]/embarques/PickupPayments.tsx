'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import type { PickupPayment, Reconciliation } from '@/lib/delivery';
import { PAYMENT_LABELS, type CargoPaymentMethod } from '@/lib/embarques';
import { jsonInit, outlineBtn, primaryBtn, type Notify } from './ui';

interface Props {
  slug: string;
  routeId: string;
  payments: PickupPayment[];
  money: (n: number) => string;
  notify: Notify;
  onChange: (next: Reconciliation) => void;
}

// Pagos por Zelle y Cash App del cierre: el chofer trae la referencia o la foto y el dueño los marca recibidos cuando los
// ve en su cuenta. Hasta entonces no cuentan como cobrados.
export function PickupPayments({ slug, routeId, payments, money, notify, onChange }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [busy, setBusy] = useState<string | null>(null);
  if (payments.length === 0) return null;

  async function mark(p: PickupPayment, received: boolean) {
    setBusy(p.stopId);
    try {
      const res = await fetch(`/api/space/${slug}/routes/${routeId}/stops/${p.stopId}/payment`, jsonInit('PATCH', { received }));
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar el pago.', "Couldn't save the payment.")));
        return;
      }
      onChange(await res.json());
      notify.success(received ? getText('Pago recibido.', 'Payment received.') : getText('Pago por confirmar otra vez.', 'Payment is pending again.'));
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(null);
    }
  }

  const sorted = [...payments].sort((a, b) => Number(!!a.confirmedAt) - Number(!!b.confirmedAt));
  return (
    <div className="mt-4">
      <h4 className="text-sm font-semibold">{getText('Pagos por Zelle y Cash App', 'Zelle and Cash App payments')}</h4>
      <ul className="mt-2 space-y-2">
        {sorted.map((p) => (
          <li key={p.stopId} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface-elevated p-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-words text-sm font-medium text-text-primary">
                {money(p.amount)} · {PAYMENT_LABELS[p.method as CargoPaymentMethod]?.[language] ?? p.method}
              </p>
              <p className="break-words text-xs text-text-muted">
                {p.displayCode} · {p.senderName}
              </p>
              <p className="break-words text-xs text-text-secondary">
                {p.reference ? `${getText('Referencia', 'Reference')}: ${p.reference}` : !p.proofPath && getText('Sin referencia ni foto', 'No reference or photo')}
                {p.proofPath && (
                  <a
                    href={`/api/space/${slug}/embarques/photo?path=${encodeURIComponent(p.proofPath)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`font-semibold underline ${p.reference ? 'ml-2' : ''}`}
                  >
                    {getText('Ver comprobante', 'View proof')}
                  </a>
                )}
              </p>
            </div>
            {p.confirmedAt ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">✓ {getText('Recibido', 'Received')}</span>
                <button type="button" onClick={() => mark(p, false)} disabled={busy !== null} className={outlineBtn}>
                  {getText('Deshacer', 'Undo')}
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => mark(p, true)} disabled={busy !== null} className={primaryBtn}>
                {busy === p.stopId ? getText('Guardando…', 'Saving…') : getText('Marcar recibido', 'Mark received')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
