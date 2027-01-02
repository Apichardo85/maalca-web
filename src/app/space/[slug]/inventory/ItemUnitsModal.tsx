'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import {
  formatDay,
  LOT_STATUS_LABEL,
  stockApi,
  StockError,
  UNIT_STATUS_LABEL,
  type Lot,
  type LotStatus,
  type LotTrace,
  type Tracking,
  type TrackingMode,
  type Unit,
} from '@/lib/inventory-units';
import { ItemEquipmentSettingsPanel } from '@/components/equipment/ItemEquipmentSettingsPanel';
import { buttonClasses } from '@/components/ds/Button';
import { X } from 'lucide-react';

export interface UnitsItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  trackingMode?: TrackingMode;
  expiryAlertDays?: number | null;
  removalDays?: number | null;
}

interface Props {
  slug: string;
  item: UnitsItem;
  onClose: () => void;
  /** Cambió el rastreo, un lote o la existencia: la lista de productos debe recargar. */
  onChanged: () => void;
  notify: (kind: 'success' | 'error', message: string) => void;
}

const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const chip = 'flex min-h-9 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40';

// Rastreo de un producto (sin rastreo / por lote / por serie), sus lotes con sus acciones y sus unidades por serie.
export function ItemUnitsModal({ slug, item, onClose, onChanged, notify }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);

  const [mode, setMode] = useState<TrackingMode>(item.trackingMode ?? 'none');
  const [savedMode, setSavedMode] = useState<TrackingMode>(item.trackingMode ?? 'none');
  const [alertDays, setAlertDays] = useState(item.expiryAlertDays?.toString() ?? '');
  const [removalDays, setRemovalDays] = useState(item.removalDays?.toString() ?? '');
  const [saving, setSaving] = useState(false);
  const [lots, setLots] = useState<Lot[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyLot, setBusyLot] = useState<string | null>(null);
  const [counting, setCounting] = useState<{ lot: Lot; value: string } | null>(null);
  const [fixing, setFixing] = useState<{ lot: Lot; date: string; reason: string } | null>(null);
  const [trace, setTrace] = useState<LotTrace | null>(null);

  async function load(current: TrackingMode) {
    setLoading(true);
    try {
      if (current === 'lot') setLots(await stockApi<Lot[]>(slug, `inventory-items/${item.id}/lots`));
      if (current === 'serial') setUnits(await stockApi<Unit[]>(slug, `inventory-items/${item.id}/units`));
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo cargar.', "Couldn't load."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(savedMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedMode]);

  const days = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.min(730, Math.round(Number(v) || 0))));

  async function saveTracking() {
    setSaving(true);
    try {
      const res = await stockApi<Tracking>(slug, `inventory-items/${item.id}/tracking`, 'PUT', {
        mode,
        expiryAlertDays: days(alertDays),
        removalDays: days(removalDays),
      });
      setSavedMode(res.mode);
      notify('success', t('Rastreo guardado.', 'Tracking saved.'));
      onChanged();
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo guardar.', "Couldn't save."));
    } finally {
      setSaving(false);
    }
  }

  async function lotAction(lot: Lot, body: Record<string, unknown>, path = '') {
    setBusyLot(lot.id);
    try {
      await stockApi<Lot>(slug, `inventory-lots/${lot.id}${path}`, path ? 'POST' : 'PATCH', body);
      await load('lot');
      onChanged();
      return true;
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo guardar.', "Couldn't save."));
      return false;
    } finally {
      setBusyLot(null);
    }
  }

  async function openTrace(lot: Lot) {
    try {
      setTrace(await stockApi<LotTrace>(slug, `inventory-lots/${lot.id}/trace`));
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo cargar.', "Couldn't load."));
    }
  }

  const modeChanged = mode !== savedMode
    || (alertDays.trim() === '' ? null : Number(alertDays)) !== (item.expiryAlertDays ?? null)
    || (removalDays.trim() === '' ? null : Number(removalDays)) !== (item.removalDays ?? null);
  const modes: { key: TrackingMode; es: string; en: string; hintEs: string; hintEn: string }[] = [
    { key: 'none', es: 'Sin rastreo', en: 'Not tracked', hintEs: 'Solo la cantidad total.', hintEn: 'Total quantity only.' },
    { key: 'lot', es: 'Por lote', en: 'By lot', hintEs: 'Lote y vencimiento; sale primero lo que vence antes.', hintEn: 'Lot and expiry; what expires first ships first.' },
    { key: 'serial', es: 'Por serie', en: 'By serial', hintEs: 'Cada unidad con su número de serie (equipos).', hintEn: 'Each unit with its serial number (equipment).' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 dark:bg-neutral-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{item.name}</h2>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {t(`${item.quantity} en existencia`, `${item.quantity} on hand`)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Cerrar', 'Close')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800"><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
        </div>

        <section className="space-y-2">
          <p className="text-sm font-semibold">{t('Cómo se lleva', 'How it is tracked')}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {modes.map((m) => (
              <button key={m.key} type="button" onClick={() => setMode(m.key)}
                className={`rounded-xl border p-3 text-left ${mode === m.key ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-gray-200 dark:border-neutral-800'}`}>
                <p className="text-sm font-semibold">{t(m.es, m.en)}</p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">{t(m.hintEs, m.hintEn)}</p>
              </button>
            ))}
          </div>
          {mode === 'lot' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs text-gray-500 dark:text-neutral-400">
                {t('Avisar días antes de vencer (vacío = el del negocio)', 'Warn days before expiry (empty = business default)')}
                <input type="number" min={0} max={730} value={alertDays} onChange={(e) => setAlertDays(e.target.value)} className={`mt-1 ${input}`} />
              </label>
              <label className="text-xs text-gray-500 dark:text-neutral-400">
                {t('Dejar de vender días antes (vacío = el del negocio)', 'Stop selling days before (empty = business default)')}
                <input type="number" min={0} max={730} value={removalDays} onChange={(e) => setRemovalDays(e.target.value)} className={`mt-1 ${input}`} />
              </label>
            </div>
          )}
          {mode !== savedMode && savedMode === 'none' && mode === 'lot' && item.quantity > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {t(`Las ${item.quantity} que tienes hoy quedan en un lote "SIN-LOTE" hasta que las cuentes o se vendan.`,
                 `The ${item.quantity} you have today go into a "SIN-LOTE" lot until you count or sell them.`)}
            </p>
          )}
          {modeChanged && (
            <button type="button" onClick={saveTracking} disabled={saving}
              className={buttonClasses('primary', 'md')}>
              {saving ? t('Guardando…', 'Saving…') : t('Guardar rastreo', 'Save tracking')}
            </button>
          )}
        </section>

        {savedMode === 'lot' && (
          <section className="space-y-2">
            <p className="text-sm font-semibold">{t('Lotes', 'Lots')}</p>
            {loading && <p className="text-xs text-gray-400">{t('Cargando…', 'Loading…')}</p>}
            {!loading && lots.length === 0 && (
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {t('Sin lotes todavía. Entran con una recepción (pestaña Recepciones) o por CSV.', 'No lots yet. They come in with a receipt (Receipts tab) or by CSV.')}
              </p>
            )}
            <div className="space-y-2">
              {lots.map((lot) => (
                <div key={lot.id} className="rounded-xl border border-gray-200/70 p-3 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">{lot.lotNumber}</p>
                    <StatusBadge lot={lot} t={t} />
                    {lot.isDemo && <span className="text-xs uppercase text-gray-400">{t('Ejemplo', 'Sample')}</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                    {t('Vence', 'Expires')} {formatDay(lot.expiresAt, language)}
                    {typeof lot.daysToExpiry === 'number' && !lot.expired && ` (${t(`${lot.daysToExpiry} días`, `${lot.daysToExpiry} days`)})`}
                    {' · '}{t(`${lot.quantityOnHand} en existencia`, `${lot.quantityOnHand} on hand`)}
                  </p>
                  {lot.notes && <p className="mt-1 whitespace-pre-line text-xs text-gray-400 dark:text-neutral-500">{lot.notes}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(['available', 'quarantine', 'recalled'] as LotStatus[]).filter((s) => s !== lot.status).map((s) => (
                      <button key={s} type="button" disabled={busyLot === lot.id} className={chip}
                        onClick={() => {
                          if (s === 'recalled' && !window.confirm(t('Un lote retirado no se vuelve a vender. ¿Seguir?', 'A recalled lot is never sold again. Continue?'))) return;
                          lotAction(lot, { status: s });
                        }}>
                        {s === 'available' ? t('Liberar', 'Release') : s === 'quarantine' ? t('Cuarentena', 'Quarantine') : t('Retirar', 'Recall')}
                      </button>
                    ))}
                    <button type="button" className={chip} disabled={busyLot === lot.id} onClick={() => setCounting({ lot, value: String(lot.quantityOnHand) })}>
                      {t('Contar', 'Count')}
                    </button>
                    <button type="button" className={chip} disabled={busyLot === lot.id} onClick={() => setFixing({ lot, date: lot.expiresAt ?? '', reason: '' })}>
                      {t('Corregir fecha', 'Fix date')}
                    </button>
                    <button type="button" className={chip} onClick={() => openTrace(lot)}>
                      {t('A quién se vendió', 'Who bought it')}
                    </button>
                  </div>
                  {counting?.lot.id === lot.id && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <label className="text-xs text-gray-500 dark:text-neutral-400">
                        {t('Contado en físico', 'Physical count')}
                        <input type="number" min={0} value={counting.value} onChange={(e) => setCounting({ lot, value: e.target.value })} className={`mt-1 w-32 ${input}`} />
                      </label>
                      <button type="button" className={chip} onClick={async () => { if (await lotAction(lot, { countedQuantity: Number(counting.value) || 0 }, '/adjust')) setCounting(null); }}>
                        {t('Guardar conteo', 'Save count')}
                      </button>
                      <button type="button" className="text-xs text-gray-400 underline" onClick={() => setCounting(null)}>{t('Cancelar', 'Cancel')}</button>
                    </div>
                  )}
                  {fixing?.lot.id === lot.id && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
                      <label className="text-xs text-gray-500 dark:text-neutral-400">
                        {t('Vence', 'Expires')}
                        <input type="date" value={fixing.date} onChange={(e) => setFixing({ ...fixing, date: e.target.value })} className={`mt-1 ${input}`} />
                      </label>
                      <label className="text-xs text-gray-500 dark:text-neutral-400">
                        {t('Motivo (queda en el lote)', 'Reason (kept on the lot)')}
                        <input value={fixing.reason} onChange={(e) => setFixing({ ...fixing, reason: e.target.value })} className={`mt-1 ${input}`} />
                      </label>
                      <button type="button" className={chip}
                        onClick={async () => {
                          const body = fixing.date ? { expiresAt: fixing.date, reason: fixing.reason } : { clearExpiresAt: true, reason: fixing.reason };
                          if (await lotAction(lot, body)) setFixing(null);
                        }}>
                        {t('Guardar', 'Save')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {savedMode === 'serial' && (
          <section className="space-y-2">
            <ItemEquipmentSettingsPanel slug={slug} itemId={item.id} />
            <p className="text-sm font-semibold">{t('Unidades por serie', 'Serialized units')}</p>
            {loading && <p className="text-xs text-gray-400">{t('Cargando…', 'Loading…')}</p>}
            {!loading && units.length === 0 && (
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {t('Sin unidades. Entran con una recepción con sus series, o por CSV.', 'No units yet. They come in with a receipt listing their serials, or by CSV.')}
              </p>
            )}
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200/70 text-sm dark:divide-neutral-800 dark:border-neutral-800">
              {units.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="font-mono text-xs">{u.serialNumber}</span>
                  <span className="text-xs text-gray-500 dark:text-neutral-400">{UNIT_STATUS_LABEL[u.status]?.[language] ?? u.status}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {trace && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4" onClick={() => setTrace(null)}>
            <div className="max-h-[85vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl bg-white p-5 dark:bg-neutral-900" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold">{t(`Lote ${trace.lot.lotNumber}`, `Lot ${trace.lot.lotNumber}`)} · {trace.itemName}</h3>
                <button type="button" onClick={() => setTrace(null)} aria-label={t('Cerrar', 'Close')} className="text-gray-400"><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
              </div>
              <a href={`/api/space/${slug}/stock-trace/${trace.lot.id}`} className={`${chip} w-fit`}>{t('Descargar CSV', 'Download CSV')}</a>
              {trace.movements.length === 0 && <p className="text-xs text-gray-500">{t('Sin movimientos.', 'No movements.')}</p>}
              <ul className="space-y-1 text-xs">
                {trace.movements.map((m) => (
                  <li key={m.movementId} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 py-1.5 dark:border-neutral-800">
                    <span>{new Date(m.at).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US')} · {m.type === 'in' ? '+' : '−'}{m.quantity}</span>
                    <span className="text-gray-500 dark:text-neutral-400">
                      {m.customerName ?? (m.invoiceNumber ? `#${m.invoiceNumber}` : m.notes ?? '')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ lot, t }: { lot: Lot; t: (es: string, en: string) => string }) {
  const label = lot.expired ? { es: 'Vencido', en: 'Expired' } : LOT_STATUS_LABEL[lot.status] ?? { es: lot.status, en: lot.status };
  const tone = lot.expired || lot.status === 'recalled'
    ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400'
    : lot.status === 'quarantine' || !lot.sellable
      ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400';
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${tone}`}>
      {t(label.es, label.en)}{!lot.expired && lot.status === 'available' && !lot.sellable ? ` · ${t('no se vende', 'not for sale')}` : ''}
    </span>
  );
}
