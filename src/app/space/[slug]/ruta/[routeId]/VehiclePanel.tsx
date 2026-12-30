'use client';

// El vehículo en el teléfono del chofer (R5 de Rutas y flota): la inspección antes de salir, si el vehículo tiene plan
// de Calidad, y las cargas de combustible durante la ruta. Las dos necesitan señal (no van por la cola sin conexión):
// la inspección se guarda una vez y el combustible crea su gasto.
import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import { uploadEquipmentFile } from '@/lib/equipment';
import type { DriverFleet } from '@/lib/delivery';

interface Props {
  slug: string;
  routeId: string;
  fleet: DriverFleet;
  currency: 'USD' | 'DOP';
  mode: 'inspection' | 'fuel';
  notify: { success: (m: string) => void; error: (m: string) => void };
  onDone: () => Promise<void> | void;
}

const big = 'w-full rounded-xl border-2 border-gray-400 dark:border-neutral-600 bg-transparent px-3 py-3 text-lg';
const btn = 'rounded-xl border-2 border-gray-400 dark:border-neutral-600 px-4 py-3 text-base font-bold active:bg-gray-200 dark:active:bg-neutral-700';
const brandBg = { backgroundColor: 'var(--brand-primary, #045AFE)' };

export function VehiclePanel({ slug, routeId, fleet, currency, mode, notify, onDone }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/api/space/${slug}/fleet/routes/${routeId}`;
  const [busy, setBusy] = useState(false);

  // Inspección
  const [values, setValues] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, boolean | undefined>>({});
  const [observations, setObservations] = useState(false);
  const [notes, setNotes] = useState('');

  // Combustible
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'l' | 'gal'>('gal');
  const [cost, setCost] = useState('');
  const [odometer, setOdometer] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const plabel = (p: DriverFleet['inspectionParameters'][number]) => (language === 'en' && p.nameEn) || p.name;

  async function post(url: string, body: unknown, ok: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar.', "Couldn't save.")));
        return false;
      }
      notify.success(ok);
      await onDone();
      return true;
    } catch {
      notify.error(t('Sin señal. Intenta de nuevo cuando tengas conexión.', 'No signal. Try again when you have a connection.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function inspect() {
    const missing = fleet.inspectionParameters.filter((p) => p.isRequired && (p.kind === 'check' ? checks[p.id] === undefined : !values[p.id]?.trim()));
    if (missing.length > 0) {
      notify.error(t(`Falta: ${missing.map(plabel).join(', ')}.`, `Missing: ${missing.map(plabel).join(', ')}.`));
      return;
    }
    type Reading = { parameterId: string; numericValue?: number; checkValue?: boolean };
    const readings = fleet.inspectionParameters.flatMap((p): Reading[] => {
      if (p.kind === 'check') return checks[p.id] === undefined ? [] : [{ parameterId: p.id, checkValue: checks[p.id] }];
      const v = Number((values[p.id] ?? '').replace(',', '.'));
      return values[p.id]?.trim() && Number.isFinite(v) ? [{ parameterId: p.id, numericValue: v }] : [];
    });
    await post(`${base}/inspection`, { readings, hasObservations: observations, notes: notes.trim() || null }, t('Inspección guardada.', 'Inspection saved.'));
  }

  async function addReceipt(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      setReceiptUrl(await uploadEquipmentFile(slug, file, file.name));
    } catch {
      notify.error(t('No se pudo subir el recibo.', "Couldn't upload the receipt."));
    } finally {
      setUploading(false);
    }
  }

  async function addFuel() {
    const q = Number(quantity.replace(',', '.'));
    const c = Number(cost.replace(',', '.'));
    if (!(q > 0) || !(c > 0)) {
      notify.error(t('Escribe la cantidad y el monto pagado.', 'Enter the quantity and the amount paid.'));
      return;
    }
    const ok = await post(`${base}/fuel`, {
      quantity: q, totalCost: c, unit, odometer: odometer.trim() ? Number(odometer) : null, receiptUrl,
    }, t('Carga de combustible guardada.', 'Fuel fill-up saved.'));
    if (ok) {
      setOpen(false);
      setQuantity('');
      setCost('');
      setOdometer('');
      setReceiptUrl(null);
    }
  }

  if (mode === 'inspection') {
    if (!fleet.inspectionPlanId) return null;
    if (fleet.preDepartureInspectionId) {
      return <p className="mt-3 text-sm font-semibold text-green-700 dark:text-green-400">✓ {t('Inspección del vehículo hecha.', 'Vehicle inspection done.')}</p>;
    }
    return (
      <div className="mt-3 space-y-3 rounded-xl bg-gray-50 p-3 dark:bg-neutral-900">
        <h3 className="text-base font-bold">
          {t('Inspección antes de salir', 'Pre-departure inspection')}: {(language === 'en' && fleet.inspectionPlanNameEn) || fleet.inspectionPlanName}
        </h3>
        {fleet.inspectionParameters.map((p) => (
          <div key={p.id}>
            <p className="text-sm font-semibold">
              {plabel(p)}{p.unit ? ` (${p.unit})` : ''}
              {(p.min != null || p.max != null) && p.kind !== 'check' && (
                <span className="ml-1 font-normal text-gray-500 dark:text-neutral-400">{p.min ?? '…'}–{p.max ?? '…'}</span>
              )}
            </p>
            {p.kind === 'check' ? (
              <div className="mt-1 grid grid-cols-2 gap-2">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    aria-pressed={checks[p.id] === v}
                    onClick={() => setChecks((c) => ({ ...c, [p.id]: v }))}
                    className={`${btn} ${checks[p.id] === v ? '!border-transparent text-white' : ''}`}
                    style={checks[p.id] === v ? brandBg : undefined}
                  >
                    {v ? t('Bien', 'OK') : t('Mal', 'Not OK')}
                  </button>
                ))}
              </div>
            ) : (
              <input type="number" inputMode="decimal" step="any" className={`${big} mt-1`} value={values[p.id] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value }))} />
            )}
          </div>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={observations} onChange={(e) => setObservations(e.target.checked)} />
          {t('Hay algo que reportar', 'There is something to report')}
        </label>
        <input className={big} placeholder={t('Nota (opcional)', 'Note (optional)')} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button type="button" disabled={busy} onClick={inspect} className="w-full rounded-xl px-4 py-3.5 text-lg font-bold text-white disabled:opacity-50" style={brandBg}>
          {busy ? t('Guardando…', 'Saving…') : t('Guardar inspección', 'Save inspection')}
        </button>
        <p className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Si algo no cumple, la oficina recibe un aviso. La ruta puede salir igual.', 'If something fails, the office gets a notice. The route can still leave.')}
        </p>
      </div>
    );
  }

  if (!fleet.vehicleId) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${btn} mt-3 w-full`}>
        ⛽ {t('Registrar combustible', 'Log fuel')}
      </button>
    );
  }
  return (
    <div className="mt-3 space-y-3 rounded-xl bg-gray-50 p-3 dark:bg-neutral-900">
      <h3 className="text-base font-bold">{t('Carga de combustible', 'Fuel fill-up')}</h3>
      <div className="flex gap-2">
        <input type="number" inputMode="decimal" min="0" step="0.01" placeholder={t('Cantidad', 'Quantity')} className={big} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <div className="grid shrink-0 grid-cols-2 gap-1">
          {(['gal', 'l'] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`${btn} !px-3 ${unit === u ? '!border-transparent text-white' : ''}`} style={unit === u ? brandBg : undefined}>
              {u === 'gal' ? t('gal', 'gal') : t('litros', 'liters')}
            </button>
          ))}
        </div>
      </div>
      <input type="number" inputMode="decimal" min="0" step="0.01" placeholder={`${t('Monto pagado', 'Amount paid')} (${currency})`} className={`${big} text-2xl font-bold`} value={cost} onChange={(e) => setCost(e.target.value)} />
      <input type="number" inputMode="decimal" min="0" step="0.1" placeholder={`${t('Odómetro', 'Odometer')} (${fleet.odometerUnit}, ${t('opcional', 'optional')})`} className={big} value={odometer} onChange={(e) => setOdometer(e.target.value)} />
      <label className={`${btn} block cursor-pointer text-center`}>
        {uploading ? t('Subiendo…', 'Uploading…') : receiptUrl ? `✓ ${t('Recibo listo', 'Receipt ready')}` : `+ ${t('Foto del recibo', 'Receipt photo')}`}
        <input type="file" accept="image/*" capture="environment" className="hidden" disabled={uploading} onChange={(e) => { void addReceipt(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className={`${btn} flex-1`}>{t('Cancelar', 'Cancel')}</button>
        <button type="button" disabled={busy || uploading} onClick={addFuel} className="flex-[2] rounded-xl px-4 py-3 text-lg font-bold text-white disabled:opacity-50" style={brandBg}>
          {busy ? t('Guardando…', 'Saving…') : t('Guardar carga', 'Save fill-up')}
        </button>
      </div>
    </div>
  );
}
