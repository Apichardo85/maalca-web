'use client';

// Líneas de una cotización: producto del catálogo (llave InventoryItemId) o línea libre, con cantidad, precio,
// descuento e impuesto por línea. Los totales se calculan igual que ProposalLines en el API (el API los recalcula).
import { useMemo, useState } from 'react';
import { X } from 'lucide-react';

export interface ProposalLineDraft {
  inventoryItemId: string | null;
  description: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
}

export interface CatalogOption {
  id: string;
  name: string;
  price: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineTotal(l: ProposalLineDraft): number {
  const q = Number(l.quantity) || 0;
  const p = Number(l.unitPrice) || 0;
  const d = Number(l.discountPercent) || 0;
  return round2(q * p * (1 - d / 100));
}

export function linesTotals(lines: ProposalLineDraft[]) {
  const subtotal = round2(lines.reduce((s, l) => s + lineTotal(l), 0));
  const tax = round2(lines.reduce((s, l) => s + round2((lineTotal(l) * (Number(l.taxRate) || 0)) / 100), 0));
  return { subtotal, tax, total: round2(subtotal + tax) };
}

/** Lo que espera el API (ProposalItem). Las filas sin descripción se descartan. */
export function linesPayload(lines: ProposalLineDraft[]) {
  return lines
    .filter((l) => l.description.trim() !== '')
    .map((l, i) => ({
      inventoryItemId: l.inventoryItemId,
      description: l.description.trim(),
      quantity: Number(l.quantity) || 0,
      unitPrice: Number(l.unitPrice) || 0,
      discountPercent: Number(l.discountPercent) || 0,
      taxRate: Number(l.taxRate) || 0,
      sortOrder: i,
    }));
}

const cell = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-2 py-2 text-sm';

export function ProposalLinesEditor({
  lines,
  onChange,
  catalog,
  linkToCatalog,
  defaultTaxRate,
  fmt,
  getText,
}: {
  lines: ProposalLineDraft[];
  onChange: (next: ProposalLineDraft[]) => void;
  catalog: CatalogOption[];
  /** true: la línea guarda la llave del producto (InventoryItemId). false: el catálogo solo llena descripción y precio. */
  linkToCatalog: boolean;
  /** % del negocio (Configuración > Impuestos). Las líneas nuevas lo traen; se puede cambiar por línea. */
  defaultTaxRate: number;
  fmt: { format: (n: number) => string };
  getText: (es: string, en: string) => string;
}) {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return catalog.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 8);
  }, [query, catalog]);

  const blank = (): ProposalLineDraft => ({ inventoryItemId: null, description: '', quantity: '1', unitPrice: '', discountPercent: '', taxRate: String(defaultTaxRate || '') });
  const set = (i: number, k: keyof ProposalLineDraft, v: string) => onChange(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const addCatalog = (c: CatalogOption) => {
    onChange([...lines, { ...blank(), inventoryItemId: linkToCatalog ? c.id : null, description: c.name, unitPrice: String(c.price ?? '') }]);
    setQuery('');
  };
  const totals = linesTotals(lines);

  return (
    <div>
      <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Productos y servicios', 'Products and services')}</label>
      {lines.length > 0 && (
        <div className="mt-1 space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="rounded-xl border border-gray-200 dark:border-neutral-800 p-3">
              <div className="flex items-start gap-2">
                <input
                  value={l.description}
                  onChange={(e) => set(i, 'description', e.target.value)}
                  maxLength={300}
                  aria-label={getText('Descripción', 'Description')}
                  placeholder={getText('Descripción', 'Description')}
                  className={cell}
                />
                <button
                  type="button"
                  onClick={() => onChange(lines.filter((_, j) => j !== i))}
                  aria-label={getText('Quitar línea', 'Remove line')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-300 dark:border-neutral-700 text-gray-400 hover:text-red-600"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              {l.inventoryItemId && (
                <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">{getText('Del catálogo: pasa al pedido con su inventario', 'From catalog: carries to the order with its stock')}</p>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Cant.', 'Qty')}
                  <input type="number" min="0" step={l.inventoryItemId ? '1' : '0.001'} inputMode="decimal" value={l.quantity} onChange={(e) => set(i, 'quantity', e.target.value)} className={`mt-0.5 ${cell}`} />
                </label>
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Precio c/u', 'Unit price')}
                  <input type="number" min="0" step="0.01" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(i, 'unitPrice', e.target.value)} className={`mt-0.5 ${cell}`} />
                </label>
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Desc. %', 'Disc. %')}
                  <input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={l.discountPercent} onChange={(e) => set(i, 'discountPercent', e.target.value)} className={`mt-0.5 ${cell}`} />
                </label>
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Impuesto %', 'Tax %')}
                  <input type="number" min="0" max="100" step="0.001" inputMode="decimal" value={l.taxRate} onChange={(e) => set(i, 'taxRate', e.target.value)} className={`mt-0.5 ${cell}`} />
                </label>
              </div>
              <p className="mt-2 text-right text-xs font-semibold">{fmt.format(lineTotal(l))}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        {catalog.length > 0 && (
          <div className="relative flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={getText('Agregar del catálogo…', 'Add from catalog…')}
              aria-label={getText('Buscar en el catálogo', 'Search the catalog')}
              className={cell}
            />
            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => addCatalog(c)} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm hover:bg-gray-50 dark:hover:bg-neutral-800">
                      <span className="truncate">{c.name}</span>
                      <span className="shrink-0 text-xs text-gray-500 dark:text-neutral-400">{fmt.format(c.price ?? 0)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => onChange([...lines, blank()])}
          className="min-h-10 rounded-lg border border-dashed border-gray-300 px-3 text-sm font-medium text-gray-600 dark:border-neutral-600 dark:text-neutral-300"
        >
          + {getText('Línea libre', 'Custom line')}
        </button>
      </div>

      {lines.length > 0 && (
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between text-gray-500 dark:text-neutral-400"><dt>Subtotal</dt><dd>{fmt.format(totals.subtotal)}</dd></div>
          <div className="flex justify-between text-gray-500 dark:text-neutral-400"><dt>{getText('Impuestos', 'Taxes')}</dt><dd>{fmt.format(totals.tax)}</dd></div>
          <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{fmt.format(totals.total)}</dd></div>
        </dl>
      )}
    </div>
  );
}
