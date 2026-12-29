'use client';

import { useEffect, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import {
  formatDay,
  stockApi,
  StockError,
  todayIso,
  type Receipt,
  type ReceiptCsvResult,
  type Supplier,
  type TrackingMode,
} from '@/lib/inventory-units';

interface PickItem {
  id: string;
  name: string;
  trackingMode?: TrackingMode;
  barcode?: string | null;
}

interface DraftLine {
  key: number;
  item: PickItem | null;
  quantity: string;
  unitCost: string;
  lotNumber: string;
  expiresAt: string;
  serials: string;
}

interface Props {
  slug: string;
  notify: (kind: 'success' | 'error', message: string) => void;
  onChanged: () => void;
}

const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const chip = 'flex min-h-9 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40';
const card = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';

let nextKey = 1;
const emptyLine = (): DraftLine => ({ key: nextKey++, item: null, quantity: '', unitCost: '', lotNumber: '', expiresAt: '', serials: '' });

// Recepciones de mercancía: lista, nueva recepción (con lote y vencimiento, o series), anular y carga por CSV.
export function ReceiptsPanel({ slug, notify, onChanged }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const fileRef = useRef<HTMLInputElement>(null);

  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [reference, setReference] = useState('');
  const [receivedAt, setReceivedAt] = useState(todayIso());
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [csv, setCsv] = useState<{ content: string; name: string; result: ReceiptCsvResult } | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        stockApi<Receipt[]>(slug, 'inventory-receipts'),
        stockApi<Supplier[]>(slug, 'suppliers'),
      ]);
      setReceipts(r);
      setSuppliers(s.filter((x) => x.isActive));
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo cargar.', "Couldn't load."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  function setLine(key: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  async function save() {
    const ready = lines.filter((l) => l.item);
    if (ready.length === 0) {
      notify('error', t('Agrega al menos un producto.', 'Add at least one product.'));
      return;
    }
    const body = {
      supplierId: supplierId || null,
      reference: reference.trim() || null,
      receivedAt: receivedAt ? new Date(`${receivedAt}T12:00:00`).toISOString() : null,
      lines: ready.map((l) => {
        const serials = l.serials.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
        const mode = l.item!.trackingMode ?? 'none';
        return {
          inventoryItemId: l.item!.id,
          quantity: mode === 'serial' ? serials.length : Number(l.quantity) || 0,
          unitCost: Number(l.unitCost) || 0,
          lotNumber: mode === 'lot' ? l.lotNumber.trim() : null,
          expiresAt: mode === 'lot' && l.expiresAt ? l.expiresAt : null,
          serials: mode === 'serial' ? serials : null,
        };
      }),
    };
    setSaving(true);
    try {
      await stockApi<Receipt>(slug, 'inventory-receipts', 'POST', body);
      notify('success', t('Recepción registrada.', 'Receipt saved.'));
      setShowNew(false);
      setLines([emptyLine()]);
      setReference('');
      await load();
      onChanged();
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo guardar.', "Couldn't save."));
    } finally {
      setSaving(false);
    }
  }

  async function voidReceipt(r: Receipt) {
    if (!window.confirm(t('Anular quita del inventario lo que entró con esta recepción. ¿Seguir?', 'Voiding removes from stock what came in with this receipt. Continue?'))) return;
    try {
      await stockApi<Receipt>(slug, `inventory-receipts/${r.id}/void`, 'POST', {});
      notify('success', t('Recepción anulada.', 'Receipt voided.'));
      await load();
      onChanged();
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo anular.', "Couldn't void."));
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const content = await file.text();
    setCsvBusy(true);
    try {
      const result = await stockApi<ReceiptCsvResult>(slug, 'inventory-receipts/import', 'POST', { csvContent: content, preview: true, supplierId: supplierId || null });
      setCsv({ content, name: file.name, result });
    } catch (err) {
      notify('error', err instanceof StockError ? err.message : t('No se pudo leer el archivo.', "Couldn't read the file."));
    } finally {
      setCsvBusy(false);
    }
  }

  async function confirmCsv() {
    if (!csv) return;
    setCsvBusy(true);
    try {
      const result = await stockApi<ReceiptCsvResult>(slug, 'inventory-receipts/import', 'POST', {
        csvContent: csv.content, preview: false, supplierId: supplierId || null, reference: reference.trim() || null,
      });
      if (result.errors.length > 0 || !result.receiptId) {
        setCsv({ ...csv, result });
        return;
      }
      notify('success', t(`Cargadas ${result.lines.length} filas en una recepción.`, `${result.lines.length} rows loaded into one receipt.`));
      setCsv(null);
      await load();
      onChanged();
    } catch (err) {
      notify('error', err instanceof StockError ? err.message : t('No se pudo cargar.', "Couldn't load."));
    } finally {
      setCsvBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setShowNew((v) => !v)} className="rounded-full px-4 py-2 text-sm font-semibold text-white" style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}>
          {showNew ? t('Cerrar', 'Close') : t('+ Nueva recepción', '+ New receipt')}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={csvBusy} className={chip}>
          {csvBusy ? t('Leyendo…', 'Reading…') : t('Cargar por CSV', 'Load from CSV')}
        </button>
      </div>
      <p className="text-xs text-gray-500 dark:text-neutral-400">
        {t('CSV con columnas Producto (o Código de barras), Lote, Vence, Cantidad, Costo; o Serie para equipos. Fechas dd/mm/aaaa o "06/2027" (fin de mes). Primero ves la vista previa; nada se guarda hasta confirmar.',
           'CSV with columns Product (or Barcode), Lot, Expires, Quantity, Cost; or Serial for equipment. Dates in your format or "06/2027" (end of month). You see a preview first; nothing is saved until you confirm.')}
      </p>

      {showNew && (
        <div className={`${card} space-y-3`}>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs text-gray-500 dark:text-neutral-400">
              {t('Proveedor', 'Supplier')}
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={`mt-1 ${input}`}>
                <option value="">{t('Sin proveedor', 'No supplier')}</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="text-xs text-gray-500 dark:text-neutral-400">
              {t('Factura o referencia', 'Invoice or reference')}
              <input value={reference} onChange={(e) => setReference(e.target.value)} className={`mt-1 ${input}`} />
            </label>
            <label className="text-xs text-gray-500 dark:text-neutral-400">
              {t('Fecha de entrada', 'Received on')}
              <input type="date" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} className={`mt-1 ${input}`} />
            </label>
          </div>

          {lines.map((l) => (
            <div key={l.key} className="space-y-2 rounded-xl border border-gray-200/70 p-3 dark:border-neutral-800">
              <ItemPicker slug={slug} value={l.item} onChange={(item) => setLine(l.key, { item })} t={t} />
              {l.item && (l.item.trackingMode ?? 'none') === 'serial' ? (
                <label className="block text-xs text-gray-500 dark:text-neutral-400">
                  {t('Series (una por línea)', 'Serials (one per line)')}
                  <textarea rows={3} value={l.serials} onChange={(e) => setLine(l.key, { serials: e.target.value })} className={`mt-1 font-mono ${input}`} />
                </label>
              ) : (
                <div className="grid gap-2 sm:grid-cols-4">
                  <label className="text-xs text-gray-500 dark:text-neutral-400">
                    {t('Cantidad', 'Quantity')}
                    <input type="number" min={0} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} className={`mt-1 ${input}`} />
                  </label>
                  {l.item?.trackingMode === 'lot' && (
                    <>
                      <label className="text-xs text-gray-500 dark:text-neutral-400">
                        {t('Lote', 'Lot')}
                        <input value={l.lotNumber} onChange={(e) => setLine(l.key, { lotNumber: e.target.value })} className={`mt-1 ${input}`} />
                      </label>
                      <label className="text-xs text-gray-500 dark:text-neutral-400">
                        {t('Vence', 'Expires')}
                        <input type="date" value={l.expiresAt} onChange={(e) => setLine(l.key, { expiresAt: e.target.value })} className={`mt-1 ${input}`} />
                      </label>
                    </>
                  )}
                  <label className="text-xs text-gray-500 dark:text-neutral-400">
                    {t('Costo unitario', 'Unit cost')}
                    <input type="number" min={0} step="0.01" value={l.unitCost} onChange={(e) => setLine(l.key, { unitCost: e.target.value })} className={`mt-1 ${input}`} />
                  </label>
                </div>
              )}
              {l.item && (l.item.trackingMode ?? 'none') === 'serial' && (
                <label className="block text-xs text-gray-500 dark:text-neutral-400 sm:w-1/4">
                  {t('Costo unitario', 'Unit cost')}
                  <input type="number" min={0} step="0.01" value={l.unitCost} onChange={(e) => setLine(l.key, { unitCost: e.target.value })} className={`mt-1 ${input}`} />
                </label>
              )}
              {lines.length > 1 && (
                <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))} className="text-xs text-red-500 underline">
                  {t('Quitar línea', 'Remove line')}
                </button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setLines((prev) => [...prev, emptyLine()])} className={chip}>{t('+ Otra línea', '+ Another line')}</button>
            <button type="button" onClick={save} disabled={saving} className="rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}>
              {saving ? t('Guardando…', 'Saving…') : t('Registrar entrada', 'Save receipt')}
            </button>
          </div>
        </div>
      )}

      {loading && <p className="text-sm text-gray-400">{t('Cargando…', 'Loading…')}</p>}
      {!loading && receipts.length === 0 && (
        <p className="text-sm text-gray-400 dark:text-neutral-500">{t('Todavía no hay recepciones.', 'No receipts yet.')}</p>
      )}
      {receipts.map((r) => (
        <div key={r.id} className={card}>
          <button type="button" className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {r.reference || t('Recepción', 'Receipt')} {r.supplierName && <span className="font-normal text-gray-500 dark:text-neutral-400">· {r.supplierName}</span>}
              </p>
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {formatDay(r.receivedAt, language)} · {t(`${r.lines.length} líneas`, `${r.lines.length} lines`)}
                {r.isDemo && ` · ${t('ejemplo', 'sample')}`}
              </p>
            </div>
            {r.status === 'voided' && (
              <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-gray-500 dark:bg-neutral-800">{t('Anulada', 'Voided')}</span>
            )}
          </button>
          {open === r.id && (
            <div className="mt-3 space-y-2">
              <ul className="space-y-1 text-xs">
                {r.lines.map((l) => (
                  <li key={l.id} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 py-1 dark:border-neutral-800">
                    <span className="font-medium">{l.itemName}</span>
                    <span className="text-gray-500 dark:text-neutral-400">
                      {l.quantity}
                      {l.lotNumber && ` · ${t('lote', 'lot')} ${l.lotNumber}`}
                      {l.expiresAt && ` · ${t('vence', 'exp.')} ${formatDay(l.expiresAt, language)}`}
                      {l.serials.length > 0 && ` · ${l.serials.slice(0, 3).join(', ')}${l.serials.length > 3 ? '…' : ''}`}
                      {l.unitCost > 0 && ` · $${l.unitCost.toFixed(2)}`}
                    </span>
                  </li>
                ))}
              </ul>
              {r.status !== 'voided' && (
                <button type="button" onClick={() => voidReceipt(r)} className="text-xs font-semibold text-red-600 underline dark:text-red-400">
                  {t('Anular recepción', 'Void receipt')}
                </button>
              )}
            </div>
          )}
        </div>
      ))}

      {csv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={() => !csvBusy && setCsv(null)}>
          <div className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 dark:bg-neutral-900" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold">{csv.name}</h2>
            {csv.result.errors.length > 0 ? (
              <>
                <p className="text-sm text-red-600 dark:text-red-400">
                  {t(`No se guardó nada: corrige ${csv.result.errors.length} fila(s) y vuelve a cargar el archivo.`, `Nothing was saved: fix ${csv.result.errors.length} row(s) and load the file again.`)}
                </p>
                <ul className="max-h-60 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-gray-600 dark:text-neutral-300">
                  {csv.result.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 dark:text-neutral-300">
                  {t(`${csv.result.lines.length} filas listas para entrar en una sola recepción.`, `${csv.result.lines.length} rows ready to go into one receipt.`)}
                </p>
                {csv.result.switchedToTracking.length > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {t('Pasan a rastreo por lote o serie (están en 0): ', 'Will switch to lot or serial tracking (they are at 0): ')}{csv.result.switchedToTracking.join(', ')}
                  </p>
                )}
                <ul className="max-h-60 space-y-1 overflow-y-auto text-xs">
                  {csv.result.lines.slice(0, 50).map((l) => (
                    <li key={l.row} className="flex justify-between gap-2 border-b border-gray-100 py-1 dark:border-neutral-800">
                      <span className="truncate">{l.itemName}</span>
                      <span className="shrink-0 text-gray-500 dark:text-neutral-400">
                        {l.serial ?? `${l.quantity} · ${l.lotNumber ?? ''}${l.expiresAt ? ` · ${formatDay(l.expiresAt, language)}` : ''}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="flex flex-col gap-2 pt-1">
              {csv.result.errors.length === 0 && (
                <button type="button" onClick={confirmCsv} disabled={csvBusy} className="rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}>
                  {csvBusy ? t('Guardando…', 'Saving…') : t('Registrar la entrada', 'Save the receipt')}
                </button>
              )}
              <button type="button" onClick={() => setCsv(null)} disabled={csvBusy} className="rounded-full border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-600 dark:border-neutral-700 dark:text-neutral-300">
                {t('Cerrar', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Buscador de producto para una línea de recepción (usa el listado de inventario que ya existe).
function ItemPicker({ slug, value, onChange, t }: { slug: string; value: PickItem | null; onChange: (i: PickItem | null) => void; t: (es: string, en: string) => string }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PickItem[]>([]);

  useEffect(() => {
    if (value || q.trim().length < 2) { setFound([]); return; }
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/space/${slug}/inventory?page=1&search=${encodeURIComponent(q.trim())}`, { cache: 'no-store' });
      const page = await res.json().catch(() => null);
      setFound((page?.data ?? []).slice(0, 8));
    }, 300);
    return () => clearTimeout(timer);
  }, [q, value, slug]);

  if (value) {
    const mode = value.trackingMode ?? 'none';
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {value.name}{' '}
          <span className="text-xs font-normal text-gray-500 dark:text-neutral-400">
            · {mode === 'lot' ? t('por lote', 'by lot') : mode === 'serial' ? t('por serie', 'by serial') : t('sin rastreo', 'not tracked')}
          </span>
        </p>
        <button type="button" onClick={() => onChange(null)} className="text-xs text-gray-400 underline">{t('Cambiar', 'Change')}</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Buscar producto por nombre o código…', 'Search product by name or code…')} className={input} />
      {found.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-gray-200 bg-white text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
          {found.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => { onChange(i); setQ(''); }} className="w-full px-3 py-2 text-left hover:bg-gray-50 dark:hover:bg-neutral-800">
                {i.name}{i.barcode && <span className="ml-2 text-xs text-gray-400">{i.barcode}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
