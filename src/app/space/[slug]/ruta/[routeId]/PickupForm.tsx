'use client';

// Modo recogida de la hoja del chofer (Embarques): cuenta lo que hay contra lo declarado, cobra y guarda. Usa la misma cola
// sin señal que las entregas. El total que vale es el que calcula el API al registrar; el de esta pantalla sale de las tarifas
// que el API mandó en la hoja, para poder cobrar sin señal.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import { PAYMENT_LABELS, type CargoPaymentMethod, type CargoRate, type CargoUnit } from '@/lib/embarques';
import type { DriverCargo, DriverPickup, PickupResult } from '@/lib/delivery';
import { postOrQueue } from '@/lib/offline-queue';
import { generateQRDataURL } from '@/lib/qr';
import { shrinkPhoto } from '@/lib/shrink-photo';
import { Stepper } from './DeliveryForm';
import { buttonClasses } from '@/components/ds/Button';
import { Camera } from 'lucide-react';

interface Props {
  slug: string;
  routeId: string;
  stopId: string;
  customerName: string;
  pickup: DriverPickup;
  /** Número de la solicitud: los bultos se numeran {code}-1, {code}-2… en el orden en que se cuentan. */
  code: number;
  cargo: DriverCargo;
  currency: 'USD' | 'DOP';
  /** Null = quedó en la cola; el resultado se lee de ahí. */
  onDone: (result: PickupResult | null) => void;
  onCancel: () => void;
  notify: { success: (m: string) => void; error: (m: string) => void };
}

interface Row {
  key: string;
  lineId: string | null;
  rateId: string | null;
  unit: CargoUnit | null;
  name: string;
  /** Lo que declaró el cliente; null = bulto que nadie declaró. */
  declared: number | null;
  qty: string;
  /** Precio que ya fijó el tarifario o el negocio al cotizar. Null = lo acuerda el chofer. */
  fixedPrice: number | null;
  price: string;
}

const num = (t: string) => {
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const priceOf = (r: Pick<Row, 'fixedPrice' | 'price'>) => r.fixedPrice ?? cents(num(r.price));
/** Los pies cúbicos miden un solo bulto (una bicicleta de 4 pies), no cuatro. */
const packagesOf = (r: Pick<Row, 'unit' | 'qty'>) => (r.unit === 'cubic_foot' ? 1 : num(r.qty));

export function PickupForm({ slug, routeId, stopId, customerName, pickup, code, cargo, currency, onDone, onCancel, notify }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  // La misma llave en cada reintento: el API no duplica el registro ni el cobro.
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const nextKey = useRef(0);

  const rateById = useMemo(() => new Map(cargo.rates.map((r) => [r.id, r])), [cargo.rates]);
  const ratePrice = (r: CargoRate | undefined) => (!r || r.unit === 'photo' ? null : pickup.isRegistered ? (r.registeredPrice ?? r.price) : r.price);
  const rateName = (r: CargoRate) => (language === 'en' && r.nameEn ? r.nameEn : r.name);

  const [rows, setRows] = useState<Row[]>(() =>
    pickup.lines.map((l) => ({
      key: l.id,
      lineId: l.id,
      rateId: l.cargoRateId,
      unit: l.unit,
      name: language === 'en' && l.descriptionEn ? l.descriptionEn : l.description,
      declared: l.quantity,
      qty: '0',
      fixedPrice: ratePrice(l.cargoRateId ? rateById.get(l.cargoRateId) : undefined) ?? l.unitPrice,
      price: '',
    })),
  );
  const [adding, setAdding] = useState(false);
  const [method, setMethod] = useState<CargoPaymentMethod | null>(cargo.paymentMethods.length === 1 ? cargo.paymentMethods[0] : null);
  const [reference, setReference] = useState('');
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [cashQr, setCashQr] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  const cashTag = cargo.cashAppTag ? `$${cargo.cashAppTag.replace(/^\$/, '')}` : null;
  useEffect(() => {
    if (method === 'cashapp' && cashTag) generateQRDataURL(`https://cash.app/${cashTag}`, 320).then(setCashQr).catch(() => setCashQr(null));
  }, [method, cashTag]);

  const patch = (key: string, p: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const counted = rows.filter((r) => num(r.qty) > 0);
  const total = cents(counted.reduce((sum, r) => sum + cents(priceOf(r) * num(r.qty)), 0));
  const packages = counted.reduce((sum, r) => sum + packagesOf(r), 0);
  const surcharge = method === 'pay_at_destination' ? cents(packages * cargo.payAtDestinationSurcharge) : 0;
  const manual = method === 'zelle' || method === 'cashapp';

  function add(rate: CargoRate | null) {
    setAdding(false);
    // Los bultos por pieza de la misma tarifa se cuentan juntos; los que se miden o cotizan van cada uno en su línea.
    const same = rate?.unit === 'piece' && rows.find((r) => r.rateId === rate.id);
    if (same) return patch(same.key, { qty: String(num(same.qty) + 1) });
    setRows((list) => [
      ...list,
      { key: `n${nextKey.current++}`, lineId: null, rateId: rate?.id ?? null, unit: rate?.unit ?? null, name: rate ? rateName(rate) : '', declared: null, qty: '1', fixedPrice: ratePrice(rate ?? undefined), price: '' },
    ]);
  }

  async function submit() {
    const missing = counted.find((r) => priceOf(r) <= 0 || !r.name.trim());
    if (counted.length === 0) return notify.error(getText('Cuenta al menos un bulto. Si no había nada, usa “No estaba” u “Omitir”.', 'Count at least one package. If there was nothing, use “Not home” or “Skip”.'));
    if (missing) return notify.error(missing.name.trim() ? getText(`Ponle precio a: ${missing.name}.`, `Set a price for: ${missing.name}.`) : getText('Describe el bulto que agregaste.', 'Describe the package you added.'));
    if (!method) return notify.error(getText('Elige cómo paga.', 'Choose how they pay.'));
    if (manual && !reference.trim() && !photo) return notify.error(getText('Escribe la referencia del pago o toma la foto del comprobante.', 'Enter the payment reference or take a photo of the receipt.'));

    setSaving(true);
    try {
      const pieces = counted.flatMap((r) => Array.from({ length: packagesOf(r) }, () => r.name.trim())).map((description, i) => ({ code: `${code}-${i + 1}`, description }));
      const stopUrl = `/api/space/${slug}/routes/${routeId}/stops/${stopId}`;
      const outcome = await postOrQueue(
        routeId,
        {
          kind: 'pickup',
          stopId,
          url: `${stopUrl}/delivery`,
          photoUrl: `${stopUrl}/payment-proof`,
          label: `${pickup.displayCode} · ${customerName}`,
          body: {
            items: counted.map((r) => ({ description: r.name.trim(), quantity: num(r.qty), unitPrice: priceOf(r), cargoRateId: r.rateId, pickupRequestLineId: r.lineId })),
            // Sin monto: el API cobra el total que él mismo calcula.
            paymentMethod: method,
            paymentReference: manual ? reference.trim() || null : null,
            notes: notes.trim() || null,
            idempotencyKey: idempotencyKey.current,
          },
          pickupResult: {
            displayCode: pickup.displayCode, total, surcharge, amountDue: cents(total + surcharge), estimatedTotal: pickup.estimatedTotal,
            difference: cents(total - pickup.estimatedTotal), paymentMethod: method, paymentAmount: cents(total + surcharge), paymentPending: manual,
            paymentReference: manual ? reference.trim() || null : null, pieces,
          },
        },
        10000,
        manual ? (photo?.blob ?? null) : null,
      );
      if (outcome.queued) {
        notify.success(getText('Sin señal: la recogida quedó guardada en el teléfono y se enviará sola.', 'No signal: the pickup is saved on the phone and will send itself.'));
        onDone(null);
        return;
      }
      if (!outcome.res.ok) {
        notify.error(await readApiError(outcome.res, getText('No se pudo registrar la recogida. Intenta de nuevo.', "Couldn't record the pickup. Try again.")));
        return;
      }
      const { pickup: saved }: { pickup: PickupResult } = await outcome.res.json();
      if (saved.total !== total) {
        notify.error(getText(`Una tarifa cambió: el total correcto es ${fmt.format(saved.amountDue)}.`, `A rate changed: the correct total is ${fmt.format(saved.amountDue)}.`));
      } else notify.success(getText('Recogida registrada.', 'Pickup recorded.'));
      onDone(saved);
    } catch {
      notify.error(getText('No se pudo enviar ni guardar en este teléfono. No cierres esta pantalla e intenta de nuevo.', "Couldn't send it or save it on this phone. Keep this screen open and try again."));
    } finally {
      setSaving(false);
    }
  }

  const input = 'w-full rounded-xl border-2 border-border bg-surface px-3 py-3 text-lg text-text-primary placeholder:text-text-muted';
  const bigBtn = 'rounded-xl border-2 border-border px-4 py-3.5 text-base font-bold active:bg-surface-muted disabled:opacity-50';
  const available = cargo.rates.filter((r) => r.isActive && (!r.destinationZoneId || r.destinationZoneId === pickup.destinationZoneId));
  const allDeclared = rows.filter((r) => r.declared !== null).every((r) => num(r.qty) === r.declared);

  return (
    <div className="mt-3 space-y-6 rounded-xl border border-border p-3 text-text-primary">
      <section>
        <h4 className="text-base font-bold">{getText('Cuenta lo que hay', "Count what's there")}</h4>
        <p className="text-sm text-text-secondary">
          {getText('Para', 'For')} {pickup.recipientName}{pickup.destinationZone && ` · ${pickup.destinationZone}`}
        </p>
        {!allDeclared && (
          <button type="button" onClick={() => setRows((l) => l.map((r) => (r.declared === null ? r : { ...r, qty: String(r.declared) })))} className={`${bigBtn} mt-3 w-full`}>
            {getText('Está todo lo declarado', 'Everything declared is here')}
          </button>
        )}
        <ul className="mt-3 space-y-3">
          {rows.map((r) => (
            <li key={r.key} className={`rounded-xl border-2 p-3 ${num(r.qty) > 0 ? 'border-brand-primary' : 'border-border'}`}>
              <div className="flex items-start justify-between gap-2">
                {r.lineId || r.rateId ? (
                  <p className="min-w-0 break-words text-lg font-bold">{r.name}</p>
                ) : (
                  <input value={r.name} maxLength={160} onChange={(e) => patch(r.key, { name: e.target.value })} aria-label={getText('Qué es', 'What is it')} placeholder={getText('Qué es: nevera, bicicleta…', 'What is it: fridge, bicycle…')} className={input} />
                )}
                {r.fixedPrice !== null && <p className="shrink-0 text-base font-semibold">{fmt.format(r.fixedPrice)}</p>}
              </div>
              <p className="text-sm text-text-secondary">
                {r.declared !== null ? `${getText('Declaró', 'Declared')}: ${r.declared}` : getText('No declarado', 'Not declared')}
                {r.unit === 'cubic_foot' && ` · ${getText('pies cúbicos', 'cubic feet')}`}
              </p>
              <div className="mt-2 flex items-end justify-between gap-2">
                {r.declared === null ? (
                  <button type="button" onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} className="min-h-11 text-sm font-semibold underline">{getText('Quitar', 'Remove')}</button>
                ) : (
                  <span className="pb-4 text-base font-bold">{getText('Hay', 'Count')}</span>
                )}
                {r.unit === 'cubic_foot' ? (
                  <input inputMode="decimal" value={r.qty} onFocus={(e) => e.target.select()} onChange={(e) => patch(r.key, { qty: e.target.value.replace(/[^\d.,]/g, '').slice(0, 7) })} aria-label={getText(`Pies cúbicos de ${r.name}`, `Cubic feet of ${r.name}`)} className={`${input} max-w-32 text-center text-2xl font-bold`} />
                ) : (
                  <Stepper value={num(r.qty)} onChange={(n) => patch(r.key, { qty: String(n) })} />
                )}
              </div>
              {r.fixedPrice === null && num(r.qty) > 0 && (
                <label className="mt-3 block text-sm font-semibold">
                  {getText('Precio acordado por cada uno', 'Agreed price each')}
                  <input inputMode="decimal" value={r.price} onChange={(e) => patch(r.key, { price: e.target.value.replace(/[^\d.,]/g, '').slice(0, 10) })} placeholder="0.00" className={`${input} mt-1`} />
                </label>
              )}
            </li>
          ))}
        </ul>
        {adding ? (
          <div className="mt-3 grid gap-2">
            {available.map((r) => (
              <button key={r.id} type="button" onClick={() => add(r)} className={`${bigBtn} flex justify-between gap-3 text-left`}>
                <span>{rateName(r)}</span>
                <span className="shrink-0">{r.unit === 'photo' ? getText('A cotizar', 'To quote') : fmt.format(ratePrice(r) ?? 0)}</span>
              </button>
            ))}
            <button type="button" onClick={() => add(null)} className={`${bigBtn} text-left`}>{getText('Otra cosa', 'Something else')}</button>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={`${bigBtn} mt-3 w-full`}>+ {getText('Bulto no declarado', 'Undeclared package')}</button>
        )}
      </section>

      <section>
        <h4 className="text-base font-bold">{getText('Cómo paga', 'How they pay')}</h4>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {cargo.paymentMethods.map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={method === m} className={`rounded-xl border-2 px-3 py-3.5 text-base font-bold ${method === m ? 'border-transparent bg-brand-primary text-white' : 'border-border'}`}>
              {PAYMENT_LABELS[m][language]}
            </button>
          ))}
        </div>
        {manual && (
          <div className="mt-3 space-y-3 rounded-xl bg-surface-muted p-3">
            <p className="text-sm text-text-secondary">{method === 'zelle' ? getText('Que envíe el Zelle a', 'They send the Zelle to') : getText('Que pague en Cash App a', 'They pay on Cash App to')}</p>
            <p className="break-all text-xl font-extrabold">{method === 'zelle' ? cargo.zelleContact : cashTag}</p>
            {method === 'cashapp' && cashQr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cashQr} alt={getText(`Código QR de Cash App ${cashTag}`, `Cash App QR code ${cashTag}`)} className="mx-auto w-52 rounded-xl bg-white p-2" />
            )}
            <p className="text-base font-semibold">{getText(`En la nota del pago: ${pickup.displayCode}`, `In the payment note: ${pickup.displayCode}`)}</p>
            <label className="block text-sm font-semibold">
              {getText('Referencia o confirmación', 'Reference or confirmation')}
              <input value={reference} maxLength={100} autoComplete="off" onChange={(e) => setReference(e.target.value)} className={`${input} mt-1`} />
            </label>
            {photo ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={getText('Comprobante', 'Receipt')} className="h-20 w-20 rounded-xl border border-border object-cover" />
                <button type="button" onClick={() => setPhoto(null)} className="min-h-11 text-sm font-semibold underline">{getText('Quitar foto', 'Remove photo')}</button>
              </div>
            ) : (
              <label className={`${bigBtn} flex cursor-pointer items-center justify-center gap-1.5 bg-surface text-center focus-within:ring-2 focus-within:ring-brand-primary`}>
                <Camera className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{getText('Foto del comprobante', 'Photo of the receipt')}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const blob = await shrinkPhoto(f);
                    setPhoto({ blob, url: URL.createObjectURL(blob) });
                  }}
                />
              </label>
            )}
            <p className="text-sm text-text-secondary">{getText('El negocio confirma este pago después de verlo en su cuenta.', 'The business confirms this payment once it shows in their account.')}</p>
          </div>
        )}
      </section>

      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-base font-semibold">{getText('Nota (opcional)', 'Note (optional)')}</summary>
        <input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} aria-label={getText('Nota', 'Note')} className={`${input} mt-2`} />
      </details>

      <div data-bottom-bar className="sticky bottom-0 -mx-3 -mb-3 rounded-b-xl border-t border-border bg-surface p-3">
        <div className="mb-2 flex items-baseline justify-between gap-2" aria-live="polite">
          <span className="text-sm text-text-secondary">
            {packages} {packages === 1 ? getText('bulto', 'package') : getText('bultos', 'packages')}
            {surcharge > 0 && ` · ${getText('recargo RD', 'DR surcharge')} ${fmt.format(surcharge)}`}
          </span>
          <span className="text-2xl font-extrabold">{fmt.format(total + surcharge)}</span>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} disabled={saving} className={`${bigBtn} flex-1`}>{getText('Cancelar', 'Cancel')}</button>
          <button type="button" onClick={submit} disabled={saving} className={buttonClasses('primary', 'md', 'flex-[2] min-h-14 text-base')}>
            {saving ? getText('Guardando…', 'Saving…') : getText('Registrar recogida', 'Record pickup')}
          </button>
        </div>
      </div>
    </div>
  );
}
