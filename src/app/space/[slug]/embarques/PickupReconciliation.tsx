'use client';

// Cuadre de las recogidas de una ruta: declarado contra recogido, cobrado por forma de pago y los pagos por Zelle o Cash App
// que el dueño confirma cuando los ve en su cuenta. Un pago sin confirmar no cuenta como cobrado.
import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { PAYMENT_LABELS, privatePhotoHref, type PickupPaymentMethod } from '@/lib/embarques';
import type { PickupPayment, Reconciliation } from '@/lib/delivery';
import { amberChip, greenChip, smallBtn, type Notify } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  recon: Reconciliation;
  /** Con las ventas, el efectivo y la transferencia. Falso cuando la pantalla ya los muestra en su cuadre de siempre. */
  withTotals: boolean;
  /** Solo dueño o gerente: sin esto no se muestra la lista de pagos por confirmar. */
  confirm?: { notify: Notify; onChange: (r: Reconciliation) => void };
}

export const hasPickups = (r: Reconciliation) => (r.packagesDeclared ?? 0) > 0 || (r.packagesCollected ?? 0) > 0;

export function PickupReconciliation({ slug, currency, recon, withTotals, confirm }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const [busy, setBusy] = useState<string | null>(null);

  const declared = recon.packagesDeclared ?? 0;
  const collected = recon.packagesCollected ?? 0;
  const toConfirm = recon.amountToConfirm ?? 0;
  const payments = [...(recon.pickupPayments ?? [])].sort((a, b) => Number(!!a.confirmedAt) - Number(!!b.confirmedAt));

  async function setReceived(p: PickupPayment, received: boolean) {
    if (!confirm) return;
    if (!received && !window.confirm(getText(`¿Desmarcar el pago de ${p.displayCode}? Queda registrada la reversa.`, `Unmark the payment for ${p.displayCode}? A reversal is recorded.`))) return;
    setBusy(p.stopId);
    try {
      const res = await fetch(`/api/space/${slug}/routes/${recon.routeId}/stops/${p.stopId}/payment`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ received }),
      });
      if (!res.ok) {
        confirm.notify.error(await readApiError(res, getText('No se pudo guardar el pago.', "Couldn't save the payment.")));
        return;
      }
      confirm.onChange(await res.json());
      confirm.notify.success(received ? getText('Pago recibido.', 'Payment received.') : getText('Pago por confirmar otra vez.', 'Payment back to unconfirmed.'));
    } catch {
      confirm.notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(null);
    }
  }

  const cell = (title: string, value: string | number, tone = '') => (
    <div key={title} className="rounded-xl bg-surface-elevated p-2">
      <dt className="text-[11px] text-text-muted">{title}</dt>
      <dd className={`mt-0.5 text-sm font-bold ${tone}`}>{value}</dd>
    </div>
  );
  const method = (m: PickupPaymentMethod) => getText(PAYMENT_LABELS[m].es, PAYMENT_LABELS[m].en);
  const amber = 'text-amber-700 dark:text-amber-400';

  return (
    <div className="mt-2 space-y-4 text-text-primary">
      <dl className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {cell(getText('Bultos declarados', 'Packages declared'), declared)}
        {cell(getText('Bultos recogidos', 'Packages picked up'), collected, declared !== collected ? amber : '')}
        {withTotals && cell(getText('Total de la ruta', 'Route total'), fmt.format(recon.salesTotal))}
        {withTotals && cell(method('cash'), fmt.format(recon.collectedCash))}
        {withTotals && cell(method('transfer'), fmt.format(recon.collectedTransfer))}
        {cell(method('zelle'), fmt.format(recon.collectedZelle ?? 0))}
        {cell(method('cashapp'), fmt.format(recon.collectedCashApp ?? 0))}
        {cell(getText('Por confirmar', 'To confirm'), fmt.format(toConfirm), toConfirm > 0 ? amber : '')}
        {cell(method('pay_at_destination'), fmt.format(recon.collectedAtDestination ?? 0))}
      </dl>
      {(recon.collectedAtDestination ?? 0) > 0 && (
        <p className="text-xs text-text-muted">{getText('“Paga en RD” todavía no ha entrado: se cobra al entregar.', '“Pays in DR” has not come in yet: it is collected on delivery.')}</p>
      )}

      {confirm && payments.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold">
            {getText('Pagos por Zelle y Cash App', 'Zelle and Cash App payments')}
            {(recon.paymentsToConfirm ?? 0) > 0 && <span className={`${amberChip} ml-2`}>{recon.paymentsToConfirm} {getText('por confirmar', 'to confirm')}</span>}
          </h4>
          <ul className="mt-2 space-y-2">
            {payments.map((p) => (
              <li key={p.stopId} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-elevated p-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span>{fmt.format(p.amount)}</span>
                    <span>{PAYMENT_LABELS[p.method as PickupPaymentMethod] ? method(p.method as PickupPaymentMethod) : p.method}</span>
                    {p.confirmedAt && <span className={greenChip}>{getText('Recibido', 'Received')}</span>}
                  </p>
                  <p className="mt-0.5 break-words text-xs text-text-muted">
                    {p.displayCode} · {p.senderName}
                    {p.reference && <> · {getText('Ref.', 'Ref.')} {p.reference}</>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.proofPath && (
                    <a href={privatePhotoHref(slug, p.proofPath)} target="_blank" rel="noopener noreferrer" className={`${smallBtn} inline-flex items-center`}>{getText('Ver comprobante', 'View proof')}</a>
                  )}
                  {p.confirmedAt ? (
                    <button type="button" disabled={busy === p.stopId} onClick={() => setReceived(p, false)} className={smallBtn}>{getText('Desmarcar', 'Unmark')}</button>
                  ) : (
                    <button type="button" disabled={busy === p.stopId} onClick={() => setReceived(p, true)} className="min-h-9 rounded-full bg-brand-primary px-3 text-xs font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50">
                      {getText('Marcar recibido', 'Mark received')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
