'use client';

import { useEffect, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { BulkPhotoUpload } from './BulkPhotoUpload';
import { ItemUnitsModal } from './ItemUnitsModal';
import { ReceiptsPanel } from './ReceiptsPanel';
import { ExpiringPanel, StockSettingsPanel, SuppliersPanel } from './StockPanels';
import type { TrackingMode } from '@/lib/inventory-units';

export interface InventoryItemRow {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  quantity: number;
  minStock: number;
  unitPrice: number;
  unit: string;
  status: string;
  barcode?: string | null;
  internalCode?: string | null;
  // false = el negocio no lleva la cuenta de este producto. Su quantity es 0 porque nadie la
  // mueve, no porque se haya agotado, así que no es "stock bajo" ni hay nada que mostrar.
  trackStock?: boolean;
  // Rastreo por lote o serie: la existencia sale de lotes y unidades (no se escribe a mano).
  trackingMode?: TrackingMode;
  expiryAlertDays?: number | null;
  removalDays?: number | null;
}

type StockTab = 'items' | 'receipts' | 'expiring' | 'suppliers' | 'settings';

interface InventoryMovementRow {
  id: string;
  type: 'in' | 'out';
  quantity: number;
  notes?: string | null;
  createdAt: string;
}

interface LowStockItem {
  id: string;
  name: string;
  quantity: number;
  minStock: number;
  unit: string;
}

interface InventorySummary {
  totalValue: number;
  totalItems: number;
  lowStockCount: number;
  lowStockItems: LowStockItem[];
  /** Cuántos items llevan seguimiento. 0 = no se controla inventario y el valor total no dice nada. */
  trackedCount?: number;
}

interface ImportDuplicate {
  row: number;
  name: string;
  currentPrice: number;
  newPrice?: number | null;
}

interface ImportResult {
  created?: number;
  updated?: number;
  skipped?: number;
  errorCount?: number;
  errors?: string[];
  duplicates?: ImportDuplicate[];
}

type ImportMode = 'preview' | 'skip' | 'update';

interface Props {
  slug: string;
  affiliateId: string;
  initialItems: InventoryItemRow[];
  initialTotal?: number;
  initialTotalPages?: number;
  initialSummary?: InventorySummary | null;
}

const UNIT_OPTIONS = ['unidad', 'kg', 'lb', 'g', 'litro', 'ml', 'caja', 'paquete', 'docena'];

// El valor guardado (UNIT_OPTIONS, en español) es el dato canónico — igual que los status del
// resto de módulos — pero se muestra traducido cuando el panel está en inglés, en vez de dejar
// escapar la palabra en español ("4 unidad in stock").
const UNIT_LABELS: Record<string, { es: string; en: string }> = {
  unidad: { es: 'unidad', en: 'unit' },
  kg: { es: 'kg', en: 'kg' },
  lb: { es: 'lb', en: 'lb' },
  g: { es: 'g', en: 'g' },
  litro: { es: 'litro', en: 'liter' },
  ml: { es: 'ml', en: 'ml' },
  caja: { es: 'caja', en: 'box' },
  paquete: { es: 'paquete', en: 'pack' },
  docena: { es: 'docena', en: 'dozen' },
};
// `qty` solo para el plural: "1 unidad" pero "2 unidades" / "0 units". Las abreviaturas (kg, ml)
// no se pluralizan.
const UNIT_PLURALS: Record<string, { es: string; en: string }> = {
  unidad: { es: 'unidades', en: 'units' },
  litro: { es: 'litros', en: 'liters' },
  caja: { es: 'cajas', en: 'boxes' },
  paquete: { es: 'paquetes', en: 'packs' },
  docena: { es: 'docenas', en: 'dozens' },
};
const unitLabel = (unit: string, language: 'es' | 'en', qty?: number) => {
  if (qty !== undefined && qty !== 1 && UNIT_PLURALS[unit]) return UNIT_PLURALS[unit][language];
  return UNIT_LABELS[unit]?.[language] ?? unit;
};

const emptyForm = { name: '', category: '', quantity: '0', minStock: '0', unitPrice: '0', unit: 'unidad', barcode: '' };

export function InventoryContent({ slug, initialItems, initialTotal, initialTotalPages, initialSummary }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<InventoryItemRow[]>(initialItems);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialTotalPages ?? 1);
  const [total, setTotal] = useState(initialTotal ?? initialItems.length);
  const [loadingPage, setLoadingPage] = useState(false);
  const [summary, setSummary] = useState<InventorySummary | null>(initialSummary ?? null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [movementFor, setMovementFor] = useState<InventoryItemRow | null>(null);
  const [movementType, setMovementType] = useState<'in' | 'out'>('in');
  const [movementQty, setMovementQty] = useState('1');
  const [movementNotes, setMovementNotes] = useState('');
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<InventoryItemRow | null>(null);
  const [historyRows, setHistoryRows] = useState<InventoryMovementRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showPhotos, setShowPhotos] = useState(false);
  // CSV con productos que ya existen: espera la decisión del dueño (actualizar u omitir) en el modal.
  const [importPending, setImportPending] = useState<{ csvContent: string; preview: ImportResult } | null>(null);
  const [tab, setTab] = useState<StockTab>('items');
  const [unitsFor, setUnitsFor] = useState<InventoryItemRow | null>(null);
  const notify = (kind: 'success' | 'error', message: string) => (kind === 'success' ? toast.success(message) : toast.error(message));

  // Desde "Por vencer": abre la ficha de lotes del producto (lo busca si no está en la página actual).
  async function openUnitsById(itemId: string, itemName: string) {
    const local = items.find((i) => i.id === itemId);
    if (local) { setUnitsFor(local); return; }
    try {
      const res = await fetch(`/api/space/${slug}/inventory?page=1&search=${encodeURIComponent(itemName)}`, { cache: 'no-store' });
      const page = await res.json();
      const found = (page?.data ?? []).find((i: InventoryItemRow) => i.id === itemId);
      if (found) setUnitsFor(found);
    } catch {
      // Sin producto no hay ficha que abrir.
    }
  }

  // Filtros — antes no había forma de buscar un item específico sin ir pasando de página en
  // página, ni de aislar solo lo que está en stock bajo. `search`/`onlyLowStock` viajan al
  // backend (ver GetInventoryAsync); `category` se arma con las categorías ya vistas en pantalla
  // porque no hay un endpoint de categorías distintas todavía.
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  // Acumulamos las categorías vistas: si se calculara solo con los items en pantalla, al filtrar por
  // una categoría el selector se quedaría con esa única opción y no habría cómo cambiar.
  const [seenCategories, setSeenCategories] = useState<string[]>([]);
  useEffect(() => {
    const fresh = items.map((i) => i.category).filter((c): c is string => !!c);
    setSeenCategories((prev) => {
      const next = Array.from(new Set([...prev, ...fresh])).sort();
      return next.length === prev.length ? prev : next;
    });
  }, [items]);
  const knownCategories = seenCategories;

  async function fetchSummary() {
    try {
      const res = await fetch(`/api/space/${slug}/inventory/summary`, { cache: 'no-store' });
      if (res.ok) setSummary(await res.json());
    } catch {
      // silencioso — la tarjeta de resumen simplemente no se actualiza.
    }
  }

  function buildQuery(targetPage: number) {
    const qs = new URLSearchParams({ page: String(targetPage) });
    if (search.trim()) qs.set('search', search.trim());
    if (category) qs.set('category', category);
    if (onlyLowStock) qs.set('lowStock', 'true');
    return qs.toString();
  }

  async function refetch(targetPage = page) {
    setLoadingPage(true);
    try {
      const res = await fetch(`/api/space/${slug}/inventory?${buildQuery(targetPage)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setItems(data?.data ?? []);
        setTotal(data?.total ?? 0);
        setTotalPages(data?.totalPages ?? 1);
        setPage(targetPage);
      }
    } finally {
      setLoadingPage(false);
    }
    fetchSummary();
  }

  // Los filtros se aplican solos: la búsqueda con una pausa de 350 ms al escribir; la categoría y
  // "stock bajo" al instante. Ya no hay que pulsar "Filtrar".
  const firstFilterRun = useRef(true);
  useEffect(() => {
    if (firstFilterRun.current) {
      firstFilterRun.current = false;
      return;
    }
    const t = setTimeout(() => refetch(1), search.trim() ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category, onlyLowStock]);

  function clearFilters() {
    setSearch('');
    setCategory('');
    setOnlyLowStock(false);
  }

  function startEdit(item: InventoryItemRow) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      category: item.category ?? '',
      quantity: String(item.quantity),
      minStock: String(item.minStock),
      unitPrice: String(item.unitPrice),
      unit: item.unit || 'unidad',
      barcode: item.barcode ?? '',
    });
    setShowForm(true);
  }

  function startNew() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm((v) => !v);
  }

  // Antes no había forma de arrepentirse de agregar/editar un item: el botón de arriba solo
  // decía "Cancelar" cuando showForm && !editingId, así que en modo edición se quedaba diciendo
  // "+ Agregar" (confuso) y la única salida real era guardar. Ahora el propio panel del
  // formulario siempre trae su ✕ visible, sin depender del estado del botón de arriba.
  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSave() {
    if (!form.name.trim() || saving) return;
    setSaving(true);
    const body = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      quantity: Number(form.quantity) || 0,
      minStock: Number(form.minStock) || 0,
      unitPrice: Number(form.unitPrice) || 0,
      unit: form.unit,
      status: 'Active',
      barcode: form.barcode.trim() || null,
    };
    try {
      const res = await fetch(
        editingId ? `/api/space/${slug}/inventory/${editingId}` : `/api/space/${slug}/inventory`,
        {
          method: editingId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) throw new Error('save failed');
      toast.success(editingId ? getText('Item actualizado.', 'Item updated.') : getText('Item agregado.', 'Item added.'));
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await refetch(editingId ? page : 1);
    } catch {
      toast.error(getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save. Try again."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (actingOn) return;
    if (!confirm(getText('¿Eliminar este item del inventario?', 'Delete this inventory item?'))) return;
    setActingOn(id);
    try {
      const res = await fetch(`/api/space/${slug}/inventory/${id}`, { method: 'DELETE' });
      if (res.status === 409) {
        const data = await res.json().catch(() => null);
        const message = data?.error?.message;
        toast.error(
          message ??
            getText(
              'No se puede eliminar: está en la receta de un plato. Quítalo de esa receta primero.',
              "Can't delete: it's used in a dish recipe. Remove it from that recipe first.",
            ),
        );
        return;
      }
      if (!res.ok) throw new Error('delete failed');
      setItems((prev) => prev.filter((i) => i.id !== id));
      toast.success(getText('Item eliminado.', 'Item deleted.'));
      fetchSummary();
    } catch {
      toast.error(getText('No se pudo eliminar. Intenta de nuevo.', "Couldn't delete. Try again."));
    } finally {
      setActingOn(null);
    }
  }

  function openMovement(item: InventoryItemRow, type: 'in' | 'out') {
    setMovementFor(item);
    setMovementType(type);
    setMovementQty('1');
    setMovementNotes('');
  }

  async function handleMovement() {
    if (!movementFor || saving) return;
    const qty = Number(movementQty);
    if (!qty || qty <= 0) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/inventory/movements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inventoryItemId: movementFor.id,
          type: movementType,
          quantity: qty,
          notes: movementNotes.trim() || null,
        }),
      });
      if (!res.ok) throw new Error('movement failed');
      toast.success(
        movementType === 'in'
          ? getText('Entrada registrada.', 'Stock in recorded.')
          : getText('Salida registrada.', 'Stock out recorded.'),
      );
      setMovementFor(null);
      await refetch(page);
    } catch {
      toast.error(getText('No se pudo registrar el movimiento.', "Couldn't record the movement."));
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(item: InventoryItemRow) {
    setHistoryFor(item);
    setHistoryLoading(true);
    setHistoryRows([]);
    try {
      const res = await fetch(`/api/space/${slug}/inventory/${item.id}/movements`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setHistoryRows(data?.data ?? []);
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  function handleExport() {
    window.location.href = `/api/space/${slug}/inventory/export`;
  }

  function triggerImport() {
    fileInputRef.current?.click();
  }

  async function postImport(csvContent: string, mode: ImportMode): Promise<ImportResult> {
    const res = await fetch(`/api/space/${slug}/inventory/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent, mode }),
    });
    if (!res.ok) throw new Error('import failed');
    return (await res.json()) as ImportResult;
  }

  // Paso 1: vista previa (no escribe nada). Sin duplicados se importa directo; con duplicados se avisa
  // y se pregunta si se actualizan los existentes.
  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Excel (.xlsx/.xls, p. ej. el export de Clover) es un zip binario: leerlo como texto da basura.
    if (/\.xlsx?$/i.test(file.name)) {
      toast.error(getText(
        'Este archivo es de Excel. Ábrelo y guárdalo como CSV (Archivo → Guardar como → CSV UTF-8), luego súbelo de nuevo.',
        'This is an Excel file. Open it and save as CSV (File → Save as → CSV UTF-8), then upload it again.',
      ));
      return;
    }
    setImporting(true);
    try {
      const csvContent = await file.text();
      const preview = await postImport(csvContent, 'preview');
      if ((preview.duplicates?.length ?? 0) > 0) {
        setImportPending({ csvContent, preview });
        return;
      }
      await finishImport(csvContent, 'skip');
    } catch {
      toast.error(getText('No se pudo importar el archivo.', "Couldn't import the file."));
    } finally {
      setImporting(false);
    }
  }

  // Paso 2: aplica la importación con la decisión tomada (skip = solo nuevos, update = nuevos + actualizar).
  async function finishImport(csvContent: string, mode: 'skip' | 'update') {
    const result = await postImport(csvContent, mode);
    const created = result.created ?? 0;
    const updated = result.updated ?? 0;
    const skipped = result.skipped ?? 0;
    const errorCount = result.errorCount ?? 0;
    // El API devuelve el detalle por fila ("Fila 4: falta el nombre…"); se muestra el primero para que el dueño sepa qué corregir.
    const firstError = Array.isArray(result.errors) && result.errors.length > 0 ? ` ${String(result.errors[0])}` : '';
    const partsEs = [
      created > 0 ? `${created} nuevos` : null,
      updated > 0 ? `${updated} actualizados` : null,
      skipped > 0 ? `${skipped} ya existían (sin cambios)` : null,
    ].filter(Boolean);
    const partsEn = [
      created > 0 ? `${created} new` : null,
      updated > 0 ? `${updated} updated` : null,
      skipped > 0 ? `${skipped} already existed (unchanged)` : null,
    ].filter(Boolean);
    if (created > 0 || updated > 0 || skipped > 0) {
      const errEs = errorCount > 0 ? ` ${errorCount} con error.${firstError}` : '';
      const errEn = errorCount > 0 ? ` ${errorCount} with errors.${firstError}` : '';
      toast.success(getText(`Importación lista: ${partsEs.join(', ')}.${errEs}`, `Import done: ${partsEn.join(', ')}.${errEn}`));
    } else {
      toast.error(getText(`No se importó ningún item. Revisa el formato del CSV.${firstError}`, `No items were imported. Check the CSV format.${firstError}`));
    }
    await refetch(1);
  }

  async function confirmImport(mode: 'skip' | 'update') {
    if (!importPending) return;
    const { csvContent } = importPending;
    setImporting(true);
    try {
      await finishImport(csvContent, mode);
      setImportPending(null);
    } catch {
      toast.error(getText('No se pudo importar el archivo.', "Couldn't import the file."));
    } finally {
      setImporting(false);
    }
  }

  const lowStockCount = summary?.lowStockCount ?? items.filter((i) => i.trackStock === true && i.quantity <= i.minStock).length;
  // Sin ningún producto con seguimiento, "valor total: $0.00" solo confunde: se omite.
  const tracksStock = (summary?.trackedCount ?? items.filter((i) => i.trackStock === true).length) > 0;
  const totalValue = tracksStock ? summary?.totalValue : undefined;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportFile} />
      <div className="px-6 py-8 max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
              {getText('Tu espacio', 'Your space')}
            </p>
            <h1 className="mt-1 text-2xl font-bold">{getText('Inventario', 'Inventory')}</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
              {getText(total === 1 ? '1 artículo' : `${total} artículos`, total === 1 ? '1 item' : `${total} items`)}
              {typeof totalValue === 'number' && (
                <> · {getText('valor total', 'total value')}: ${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (showForm ? closeForm() : startNew())}
            className="shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
          >
            {showForm ? getText('Cancelar', 'Cancel') : getText('+ Agregar', '+ Add')}
          </button>
        </div>


        <ModuleIntro
          id="inventario"
          className="mt-4"
          summary={getText('Lleva cuántas unidades tienes de cada artículo y, si lo necesitas, por lote con vencimiento o por número de serie.', 'Track how many units you have of each item and, if you need to, by lot with expiry date or by serial number.')}
          steps={[
            getText('En Productos, agrega cada artículo con su cantidad y su mínimo; si baja del mínimo, sale un aviso arriba.', 'In Products, add each item with its quantity and minimum; if it drops below, a warning shows above.'),
            getText('Con Lote o serie eliges cómo se lleva: sin rastreo, por lote (sale primero lo que vence antes) o por serie.', 'Use Lot or serial to choose how it is tracked: no tracking, by lot (what expires first goes out first) or by serial.'),
            getText('En Recepciones registras lo que entra; en Por vencer ves los lotes que se acercan a su fecha.', 'Record what comes in under Receipts; Expiring shows the lots nearing their date.'),
            getText('En Ajustes de lotes decides con cuántos días avisar y cuándo dejar de vender. Las ventas descuentan existencias solas.', 'In Lot settings choose how many days ahead to warn and when to stop selling. Sales deduct stock automatically.'),
          ]}
        />

        <div className="mt-4 -mx-1 flex gap-1 overflow-x-auto pb-1">
          {([
            ['items', 'Productos', 'Products'],
            ['receipts', 'Recepciones', 'Receipts'],
            ['expiring', 'Por vencer', 'Expiring'],
            ['suppliers', 'Proveedores', 'Suppliers'],
            ['settings', 'Ajustes de lotes', 'Lot settings'],
          ] as [StockTab, string, string][]).map(([key, es, en]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold ${
                tab === key
                  ? 'bg-gray-900 text-white dark:bg-white dark:text-neutral-900'
                  : 'text-gray-600 hover:bg-gray-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {getText(es, en)}
            </button>
          ))}
        </div>

        {tab === 'receipts' && <div className="mt-4"><ReceiptsPanel slug={slug} notify={notify} onChanged={() => { refetch(page); fetchSummary(); }} /></div>}
        {tab === 'expiring' && <div className="mt-4"><ExpiringPanel slug={slug} notify={notify} onOpenItem={openUnitsById} /></div>}
        {tab === 'suppliers' && <div className="mt-4"><SuppliersPanel slug={slug} notify={notify} /></div>}
        {tab === 'settings' && <div className="mt-4"><StockSettingsPanel slug={slug} notify={notify} /></div>}

        {tab === 'items' && (<>
        {/* Alerta de stock bajo — antes solo era una línea de texto que además reemplazaba el
            conteo total de items, así que nunca se veían los dos datos a la vez. Ahora es un
            banner propio, nombra los items (como ya hace el mismo banner en el Dashboard) y
            ofrece un atajo directo para filtrar solo esos. */}
        {lowStockCount > 0 && (
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700 dark:bg-amber-950">
            <span className="text-lg">⚠️</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                {getText(`${lowStockCount} item(s) con stock bajo`, `${lowStockCount} item(s) low on stock`)}
              </p>
              {summary?.lowStockItems && summary.lowStockItems.length > 0 && (
                <p className="mt-0.5 truncate text-xs text-amber-700 dark:text-amber-300">
                  {summary.lowStockItems.slice(0, 5).map((i) => i.name).join(', ')}
                  {summary.lowStockItems.length > 5 && '…'}
                </p>
              )}
            </div>
            {!onlyLowStock && (
              <button
                type="button"
                onClick={() => setOnlyLowStock(true)}
                className="shrink-0 rounded-full border border-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-600 dark:text-amber-200"
              >
                {getText('Ver solo estos', 'View only these')}
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300"
          >
            {getText('Exportar CSV', 'Export CSV')}
          </button>
          <button
            type="button"
            onClick={triggerImport}
            disabled={importing}
            className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40"
          >
            {importing ? getText('Importando…', 'Importing…') : getText('Importar CSV', 'Import CSV')}
          </button>
          <button
            type="button"
            onClick={() => setShowPhotos(true)}
            className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300"
          >
            {getText('Subir fotos', 'Upload photos')}
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
          {getText(
            '¿Vienes de Clover? Exporta tus items, guárdalos como CSV e impórtalos aquí. Columnas de tienda opcionales: Marca, Producto base, Variante, Peso oz, Peligroso, Destacado, Precio volumen (ej. "6:24.99; 12:22.50"). Fotos: usa «Subir fotos» y nombra cada archivo con el código de barras del producto.',
            'Coming from Clover? Export your items, save them as CSV and import them here. Optional store columns: Brand, Base product, Variant, Weight oz, Hazmat, Featured, Volume pricing (e.g. "6:24.99; 12:22.50"). Photos: use “Upload photos” and name each file after the product barcode.',
          )}
        </p>

        {/* Filtros — antes no había ninguno: con más de 20 items (una página) no había forma de
            encontrar uno específico sin pasar de página en página. */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={getText('Buscar por nombre o código…', 'Search by name or code…')}
            className="min-h-11 flex-1 min-w-[160px] rounded-full border border-gray-300 dark:border-neutral-700 bg-transparent px-4 text-sm"
          />
          {knownCategories.length > 0 && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 rounded-full border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm"
            >
              <option value="">{getText('Toda categoría', 'All categories')}</option>
              {knownCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setOnlyLowStock((v) => !v)}
            className={`flex min-h-11 items-center justify-center rounded-full border px-3 text-xs font-semibold ${
              onlyLowStock
                ? 'border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-amber-900/40 dark:text-amber-200'
                : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
            }`}
          >
            {getText('Solo stock bajo', 'Low stock only')}
          </button>
          {(search || category || onlyLowStock) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-gray-400 underline hover:text-gray-600 dark:text-neutral-500"
            >
              {getText('Limpiar', 'Clear')}
            </button>
          )}
        </div>

        {showForm && (
          <div className="mt-4 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">
                {editingId ? getText('Editar item', 'Edit item') : getText('Nuevo item', 'New item')}
              </p>
              <button
                type="button"
                onClick={closeForm}
                aria-label={getText('Cerrar', 'Close')}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
              >
                ✕
              </button>
            </div>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={getText('Nombre del insumo', 'Supply name')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <input
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              placeholder={getText('Categoría (opcional)', 'Category (optional)')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <div>
              <input
                value={form.barcode}
                onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                placeholder={getText('Código de barra (opcional, UPC/EAN)', 'Barcode (optional, UPC/EAN)')}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
              {/* Si el producto de fábrica no trae código propio, el backend siempre genera uno
                  interno al guardar (InternalCode) — nunca queda sin identificador. */}
              {editingId && (
                <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                  {getText('Código interno', 'Internal code')}:{' '}
                  {items.find((i) => i.id === editingId)?.internalCode ?? '—'}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Cantidad', 'Quantity')}</label>
                <input
                  type="number"
                  value={form.quantity}
                  onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                  disabled={!!editingId && (items.find((i) => i.id === editingId)?.trackingMode ?? 'none') !== 'none'}
                  title={getText('Con lote o serie la cantidad sale de sus lotes o unidades.', 'With lots or serials the quantity comes from them.')}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm disabled:opacity-50"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Unidad', 'Unit')}</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                  className="mt-1 w-full min-h-11 rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>{unitLabel(u, language)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Mínimo', 'Min stock')}</label>
                <input
                  type="number"
                  value={form.minStock}
                  onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Costo unit.', 'Unit cost')}</label>
                <input
                  type="number"
                  value={form.unitPrice}
                  onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={!form.name.trim() || saving}
                className="flex-1 rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
              >
                {saving
                  ? getText('Guardando…', 'Saving…')
                  : editingId
                    ? getText('Guardar cambios', 'Save changes')
                    : getText('Agregar al inventario', 'Add to inventory')}
              </button>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2.5 text-sm font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40"
              >
                {getText('Cancelar', 'Cancel')}
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-3">
          {items.length === 0 && (
            <p className="text-sm text-gray-400 dark:text-neutral-500">
              {loadingPage
                ? getText('Cargando…', 'Loading…')
                : search || category || onlyLowStock
                  ? getText('Ningún item coincide con los filtros.', 'No items match the filters.')
                  : getText('Todavía no hay items en el inventario.', 'No inventory items yet.')}
            </p>
          )}
          {items.map((item) => {
            const lowStock = item.trackStock === true && item.quantity <= item.minStock;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold">{item.name}</p>
                      {(item.trackingMode === 'lot' || item.trackingMode === 'serial') && (
                        <span className="shrink-0 rounded-full bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-neutral-300">
                          {item.trackingMode === 'lot' ? getText('Por lote', 'By lot') : getText('Por serie', 'By serial')}
                        </span>
                      )}
                      {lowStock && (
                        <span className="shrink-0 rounded-full bg-amber-100 dark:bg-amber-500/15 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                          {getText('Stock bajo', 'Low stock')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                      {[
                        item.category,
                        item.trackStock === true
                          ? getText(
                              `${item.quantity} ${unitLabel(item.unit || 'unidad', 'es', item.quantity)} en stock (mín. ${item.minStock})`,
                              `${item.quantity} ${unitLabel(item.unit || 'unidad', 'en', item.quantity)} in stock (min ${item.minStock})`,
                            )
                          : getText('Sin control de stock', 'Stock not tracked'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {(item.barcode || item.internalCode) && (
                      <p className="mt-0.5 truncate text-xs text-gray-400 dark:text-neutral-500">
                        {item.barcode
                          ? `${getText('Cód. barra', 'Barcode')}: ${item.barcode}`
                          : `${getText('Cód. interno', 'Internal code')}: ${item.internalCode}`}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    {/* Con lote o serie la existencia entra por recepción y sale por venta: sin +/− a mano. */}
                    {(item.trackingMode ?? 'none') === 'none' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openMovement(item, 'in')}
                          className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 text-xs font-semibold text-gray-600 dark:text-neutral-300"
                        >
                          {getText('+ Entrada', '+ In')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openMovement(item, 'out')}
                          className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 text-xs font-semibold text-gray-600 dark:text-neutral-300"
                        >
                          {getText('− Salida', '− Out')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setUnitsFor(item)}
                      className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 text-xs font-semibold text-gray-600 dark:text-neutral-300"
                    >
                      {item.trackingMode === 'lot'
                        ? getText('Lotes', 'Lots')
                        : item.trackingMode === 'serial'
                          ? getText('Series', 'Serials')
                          : getText('Lote o serie', 'Lot or serial')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openHistory(item)}
                      className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 text-xs font-semibold text-gray-600 dark:text-neutral-300"
                    >
                      {getText('Historial', 'History')}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-2.5 text-xs font-semibold text-gray-600 dark:text-neutral-300"
                    >
                      {getText('Editar', 'Edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      disabled={actingOn === item.id}
                      className="flex min-h-11 items-center justify-center rounded-full border border-red-200 dark:border-red-900/50 px-2.5 text-xs font-semibold text-red-600 dark:text-red-400 disabled:opacity-40"
                    >
                      {getText('Eliminar', 'Delete')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => refetch(page - 1)}
              disabled={page <= 1 || loadingPage}
              className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-4 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40"
            >
              {getText('Anterior', 'Previous')}
            </button>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {getText(`Página ${page} de ${totalPages}`, `Page ${page} of ${totalPages}`)}
            </p>
            <button
              type="button"
              onClick={() => refetch(page + 1)}
              disabled={page >= totalPages || loadingPage}
              className="flex min-h-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-4 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40"
            >
              {getText('Siguiente', 'Next')}
            </button>
          </div>
        )}
        </>)}
      </div>

      {unitsFor && (
        <ItemUnitsModal
          slug={slug}
          item={unitsFor}
          notify={notify}
          onClose={() => setUnitsFor(null)}
          onChanged={() => { refetch(page); fetchSummary(); }}
        />
      )}

      {showPhotos && (
        <BulkPhotoUpload slug={slug} onClose={() => setShowPhotos(false)} onDone={() => refetch(page)} />
      )}

      {importPending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={() => !importing && setImportPending(null)}>
          <div
            className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white dark:bg-neutral-900 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">
              {getText('Algunos productos ya existen', 'Some products already exist')}
            </h2>
            <p className="text-sm text-gray-600 dark:text-neutral-300">
              {getText(
                `${importPending.preview.duplicates?.length ?? 0} del archivo ya están en tu inventario (mismo nombre). ¿Quieres actualizarlos con los datos del archivo?`,
                `${importPending.preview.duplicates?.length ?? 0} in the file are already in your inventory (same name). Update them with the data from the file?`,
              )}
            </p>
            <ul className="space-y-1 rounded-lg border border-gray-200/70 dark:border-neutral-800 p-3 text-xs">
              {(importPending.preview.duplicates ?? []).slice(0, 8).map((d) => (
                <li key={`${d.row}-${d.name}`} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{d.name}</span>
                  <span className="shrink-0 text-gray-500 dark:text-neutral-400">
                    {d.newPrice != null && d.newPrice !== d.currentPrice
                      ? `$${d.currentPrice.toFixed(2)} → $${d.newPrice.toFixed(2)}`
                      : `$${d.currentPrice.toFixed(2)}`}
                  </span>
                </li>
              ))}
              {(importPending.preview.duplicates?.length ?? 0) > 8 && (
                <li className="text-gray-400 dark:text-neutral-500">
                  {getText(`y ${(importPending.preview.duplicates?.length ?? 0) - 8} más…`, `and ${(importPending.preview.duplicates?.length ?? 0) - 8} more…`)}
                </li>
              )}
            </ul>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {getText(
                `Se crearán ${importPending.preview.created ?? 0} productos nuevos en cualquier caso. Al actualizar, las celdas vacías del archivo no borran lo que ya tienes.`,
                `${importPending.preview.created ?? 0} new products will be created either way. When updating, empty cells in the file won't erase existing values.`,
              )}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => confirmImport('update')}
                disabled={importing}
                className="rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
              >
                {importing ? getText('Importando…', 'Importing…') : getText('Actualizar existentes', 'Update existing')}
              </button>
              <button
                type="button"
                onClick={() => confirmImport('skip')}
                disabled={importing}
                className="rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              >
                {getText('Omitir duplicados', 'Skip duplicates')}
              </button>
              <button
                type="button"
                onClick={() => setImportPending(null)}
                disabled={importing}
                className="rounded-full px-4 py-2 text-sm font-semibold text-gray-500 dark:text-neutral-400 disabled:opacity-40"
              >
                {getText('Cancelar importación', 'Cancel import')}
              </button>
            </div>
          </div>
        </div>
      )}

      {movementFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={() => setMovementFor(null)}>
          <div
            className="max-h-[90vh] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white dark:bg-neutral-900 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold">
              {movementType === 'in'
                ? getText('Registrar entrada', 'Record stock in')
                : getText('Registrar salida', 'Record stock out')}
            </h2>
            <p className="text-xs text-gray-500 dark:text-neutral-400">{movementFor.name}</p>
            <div>
              <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Cantidad', 'Quantity')}</label>
              <input
                type="number"
                min={1}
                value={movementQty}
                onChange={(e) => setMovementQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <input
              value={movementNotes}
              onChange={(e) => setMovementNotes(e.target.value)}
              placeholder={getText('Nota (opcional)', 'Note (optional)')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMovementFor(null)}
                className="flex-1 rounded-full border border-gray-300 dark:border-neutral-700 px-4 py-2.5 text-sm font-semibold text-gray-600 dark:text-neutral-300"
              >
                {getText('Cancelar', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleMovement}
                disabled={saving || !Number(movementQty)}
                className="flex-1 rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
                style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
              >
                {saving ? getText('Guardando…', 'Saving…') : getText('Confirmar', 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {historyFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={() => setHistoryFor(null)}>
          <div
            className="max-h-[80vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white dark:bg-neutral-900 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{getText('Historial de movimientos', 'Movement history')}</h2>
              <button type="button" onClick={() => setHistoryFor(null)} className="text-sm text-gray-400">
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-500 dark:text-neutral-400">{historyFor.name}</p>
            {historyLoading ? (
              <p className="text-sm text-gray-400 dark:text-neutral-500">{getText('Cargando…', 'Loading…')}</p>
            ) : historyRows.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-neutral-500">
                {getText('Sin movimientos registrados todavía.', 'No movements recorded yet.')}
              </p>
            ) : (
              <div className="space-y-2">
                {historyRows.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200/70 dark:border-neutral-800 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className={m.type === 'in' ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-red-600 dark:text-red-400'}>
                        {m.type === 'in' ? getText('+ Entrada', '+ In') : getText('− Salida', '− Out')} · {m.quantity}
                      </p>
                      {m.notes && <p className="mt-0.5 truncate text-gray-500 dark:text-neutral-400">{m.notes}</p>}
                    </div>
                    <p className="shrink-0 text-gray-400 dark:text-neutral-500">
                      {new Date(m.createdAt).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
