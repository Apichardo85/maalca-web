'use client';

// Parada de recogida en la hoja del chofer: lo declarado y, ya registrada, total, cobro y códigos para marcar los bultos.
// Los códigos y las etiquetas salen de la hoja guardada: también funcionan sin señal.
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter } from '@/lib/receivables';
import { formatDay, PAYMENT_LABELS, type CargoPaymentMethod } from '@/lib/embarques';
import type { DriverPickup } from '@/lib/delivery';
import { generateQRDataURL } from '@/lib/qr';
import { buttonClasses } from '@/components/ds/Button';

interface Props {
  pickup: DriverPickup;
  businessName: string;
  routeDate: string;
  currency: 'USD' | 'DOP';
  onError: (m: string) => void;
}

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

export function PickupSummary({ pickup, businessName, routeDate, currency, onError }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const r = pickup.result;

  async function printLabels() {
    if (!r) return;
    // La ventana se abre antes de cualquier espera: si no, el navegador la bloquea.
    const w = window.open('', '_blank');
    if (!w) return onError(getText('El navegador bloqueó la ventana de impresión.', 'The browser blocked the print window.'));
    const labels = await Promise.all(
      r.pieces.map(async (p, i) => {
        const qr = await generateQRDataURL(p.code, 300);
        return `<section><img src="${qr}" alt=""><div><b class="b">${esc(businessName)}</b><p class="c">${esc(p.code)}</p><p>${i + 1} ${getText('de', 'of')} ${r.pieces.length} · ${esc(p.description)}</p><p><b>${esc(pickup.recipientName)}</b></p><p>${esc([pickup.destinationZone, formatDay(routeDate, language)].filter(Boolean).join(' · '))}</p></div></section>`;
      }),
    );
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${esc(pickup.displayCode)}</title><style>@page{margin:5mm}body{font-family:sans-serif;margin:0;color:#111}section{display:flex;gap:10px;align-items:center;width:92mm;max-width:100%;box-sizing:border-box;border:1px dashed #999;padding:8px;margin:0 0 4mm;break-inside:avoid}img{width:34mm;flex:none}p{margin:3px 0;font-size:13px;overflow-wrap:anywhere}.b{font-size:12px}.c{font:800 28px sans-serif}</style></head><body>${labels.join('')}<script>window.onload=function(){window.print()}</script></body></html>`,
    );
    w.document.close();
  }

  if (!r) {
    return (
      <div className="text-sm">
        <p className="font-semibold">{getText('Declaró', 'Declared')}</p>
        <ul className="mt-1 space-y-0.5">
          {pickup.lines.map((l) => (
            <li key={l.id}>{l.quantity} × {language === 'en' && l.descriptionEn ? l.descriptionEn : l.description}</li>
          ))}
        </ul>
        <p className="mt-1 text-text-secondary">
          {getText('Estimado', 'Estimate')}: {fmt.format(pickup.estimatedTotal)}{pickup.needsQuote && ` ${getText('+ por cotizar', '+ to be quoted')}`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-muted p-3 text-text-primary">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm">
          {r.paymentMethod ? (PAYMENT_LABELS[r.paymentMethod as CargoPaymentMethod]?.[language] ?? r.paymentMethod) : ''}
          {r.paymentPending && <span className="font-semibold text-amber-700 dark:text-amber-300"> · {getText('por confirmar', 'to confirm')}</span>}
          {r.surcharge > 0 && <span className="text-text-secondary"> · {getText('recargo', 'surcharge')} {fmt.format(r.surcharge)}</span>}
        </span>
        <span className="text-xl font-extrabold">{fmt.format(r.amountDue)}</span>
      </div>
      <div>
        <p className="text-sm font-semibold">{getText('Escribe este código en cada bulto', 'Write this code on each package')}</p>
        <ul className="mt-1 divide-y divide-border">
          {r.pieces.map((p) => (
            <li key={p.code} className="flex items-baseline justify-between gap-3 py-1.5">
              <span className="text-2xl font-extrabold tabular-nums">{p.code}</span>
              <span className="min-w-0 break-words text-right text-sm text-text-secondary">{p.description}</span>
            </li>
          ))}
        </ul>
      </div>
      <button type="button" onClick={printLabels} className={buttonClasses('secondary', 'md', 'min-h-12 w-full')}>
        {getText('Imprimir etiquetas', 'Print labels')}
      </button>
    </div>
  );
}
