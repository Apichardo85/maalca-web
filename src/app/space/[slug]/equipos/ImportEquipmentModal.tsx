'use client';

import { useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { Modal } from '@/components/ui/Modal';
import { equipApi, formatDay, money, OWNERSHIP_LABEL, ui, type Ownership } from '@/lib/equipment';

interface ImportLine {
  row: number;
  itemName: string;
  serial: string;
  ownership: Ownership;
  newUnit: boolean;
  customerName?: string | null;
  newCustomer: boolean;
  siteName?: string | null;
  newSite: boolean;
  installedAt?: string | null;
  warrantyUntil?: string | null;
  lastService?: string | null;
  rate?: number | null;
  cycle?: string | null;
  paidThrough?: string | null;
}

interface ImportResult {
  preview: boolean;
  rows: number;
  lines: ImportLine[];
  errors: string[];
  newCustomers: string[];
  newSites: string[];
  switchedToSerial: string[];
  receiptId?: string | null;
}

const TEMPLATE =
  'Producto;Serie;Propiedad;Cliente;RNC;Sede;Dirección;Ubicación;Instalado;Garantía;Último servicio;Tarifa;Ciclo;Depósito;Desde;Cobrado hasta;Costo\n' +
  'Monitor de signos;SN-0001;bodega;;;;;;;;;;;;;;850\n' +
  'Monitor de signos;SN-0002;vendido;Hospital Central;101000001;Piso 3;Av. Principal 10;Sala 2;2026-10-01;;2026-11-15;;;;;;850\n' +
  'Cama eléctrica;CB-0100;rentado;Clínica Nueva;;Sede Este;;Habitación 4;2026-09-05;;;150;mensual;300;2026-09-05;2026-11-30;1200\n';

// Carga inicial de equipos por CSV: vista previa con lo que se crea (clientes, sedes, series) y nada se guarda hasta confirmar.
export function ImportEquipmentModal({ slug, onClose, onDone }: { slug: string; onClose: () => void; onDone: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; content: string } | null>(null);
  const [createCustomers, setCreateCustomers] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (content: string, preview: boolean, create: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await equipApi<ImportResult>(slug, 'equipment-import', 'POST', { csvContent: content, preview, createMissingCustomers: create });
      setResult(r);
      if (!preview && r.errors.length === 0) onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const content = await f.text();
    setFile({ name: f.name, content });
    await run(content, true, createCustomers);
  };

  const downloadTemplate = () => {
    const blob = new Blob(['\ufeff' + TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'equipos-plantilla.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const saved = result && !result.preview && result.errors.length === 0;
  const counts = result ? {
    own: result.lines.filter((l) => l.ownership === 'own').length,
    customer: result.lines.filter((l) => l.ownership === 'customer').length,
    rented: result.lines.filter((l) => l.ownership === 'rented').length,
  } : null;

  return (
    <Modal isOpen onClose={() => !busy && onClose()} title={t('Cargar equipos por CSV', 'Load equipment from CSV')} size="lg">
      <div className="space-y-3 text-sm">
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
        {!saved && (
          <>
            <p className={ui.muted}>
              {t('Una fila por equipo. Obligatorias: Producto (o código de barras) y Serie. Propiedad: bodega, vendido o rentado (con cliente y sin propiedad = vendido). Rentado lleva Tarifa, Ciclo y Desde; "Cobrado hasta" marca los meses ya cobrados fuera de MaalCa. "Último servicio" fija el próximo preventivo. Fechas aaaa-mm-dd.',
                 'One row per unit. Required: Product (or barcode) and Serial. Ownership: stock, sold or rented (with a customer and no ownership = sold). Rented needs Rate, Cycle and Start; "Paid through" marks periods already billed outside MaalCa. "Last service" sets the next preventive. Dates yyyy-mm-dd.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={ui.primary} onClick={() => fileRef.current?.click()} disabled={busy}>
                {busy ? t('Leyendo…', 'Reading…') : file ? t('Elegir otro archivo', 'Choose another file') : t('Elegir archivo', 'Choose file')}
              </button>
              <button type="button" className={ui.secondary} onClick={downloadTemplate}>{t('Descargar plantilla', 'Download template')}</button>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={createCustomers} disabled={busy}
                onChange={(e) => { setCreateCustomers(e.target.checked); if (file) void run(file.content, true, e.target.checked); }} />
              {t('Crear los clientes que no existan (por nombre y RNC)', 'Create customers that do not exist (by name and tax ID)')}
            </label>
          </>
        )}
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}

        {result && result.errors.length > 0 && (
          <div className="rounded-lg bg-red-50 p-3 dark:bg-red-900/20">
            <p className="font-semibold text-red-700 dark:text-red-300">
              {t(`No se guardó nada: corrige ${result.errors.length} fila(s) y vuelve a cargar el archivo.`, `Nothing was saved: fix ${result.errors.length} row(s) and load the file again.`)}
            </p>
            <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-red-700 dark:text-red-300">
              {result.errors.slice(0, 100).map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          </div>
        )}

        {result && result.errors.length === 0 && counts && (
          <div className="space-y-2">
            <p className="font-semibold">
              {saved ? t(`Listo: ${result.lines.length} equipos cargados.`, `Done: ${result.lines.length} units loaded.`)
                : t(`Vista previa: ${result.lines.length} equipos. Nada se guardó todavía.`, `Preview: ${result.lines.length} units. Nothing saved yet.`)}
            </p>
            <p className={ui.muted}>
              {t(`${counts.own} en bodega · ${counts.customer} vendidos · ${counts.rented} rentados`, `${counts.own} in stock · ${counts.customer} sold · ${counts.rented} rented`)}
              {result.newCustomers.length > 0 ? ` · ${t('clientes nuevos', 'new customers')}: ${result.newCustomers.join(', ')}` : ''}
              {result.newSites.length > 0 ? ` · ${t('sedes nuevas', 'new sites')}: ${result.newSites.length}` : ''}
              {result.switchedToSerial.length > 0 ? ` · ${t('pasan a rastreo por serie', 'switch to serial tracking')}: ${result.switchedToSerial.join(', ')}` : ''}
            </p>
            <div className="max-h-72 overflow-auto rounded-lg border border-gray-200 dark:border-neutral-800">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-left dark:bg-neutral-900">
                  <tr>
                    <th className="px-2 py-1">{t('Fila', 'Row')}</th>
                    <th className="px-2 py-1">{t('Equipo', 'Unit')}</th>
                    <th className="px-2 py-1">{t('Propiedad', 'Ownership')}</th>
                    <th className="px-2 py-1">{t('Cliente y sede', 'Customer and site')}</th>
                    <th className="px-2 py-1">{t('Fechas', 'Dates')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.lines.map((l) => (
                    <tr key={l.row} className="border-t border-gray-100 dark:border-neutral-800">
                      <td className="px-2 py-1">{l.row}</td>
                      <td className="px-2 py-1">{l.itemName} · {l.serial}{l.newUnit ? '' : ` (${t('ya en bodega', 'already in stock')})`}</td>
                      <td className="px-2 py-1">{OWNERSHIP_LABEL[l.ownership]?.[language]}{l.rate ? ` · ${money(l.rate, language)} ${l.cycle === 'weekly' ? t('sem.', 'wk') : t('mes', 'mo')}` : ''}</td>
                      <td className="px-2 py-1">
                        {l.customerName ?? '—'}{l.newCustomer ? ` (${t('nuevo', 'new')})` : ''}
                        {l.siteName ? ` · ${l.siteName}${l.newSite ? ` (${t('nueva', 'new')})` : ''}` : ''}
                      </td>
                      <td className="px-2 py-1">
                        {l.installedAt ? `${t('Inst.', 'Inst.')} ${formatDay(l.installedAt, language)}` : ''}
                        {l.warrantyUntil ? ` · ${t('Gar.', 'Warr.')} ${formatDay(l.warrantyUntil, language)}` : ''}
                        {l.lastService ? ` · ${t('Serv.', 'Serv.')} ${formatDay(l.lastService, language)}` : ''}
                        {l.paidThrough ? ` · ${t('Cobrado hasta', 'Paid through')} ${formatDay(l.paidThrough, language)}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose} disabled={busy}>{saved ? t('Cerrar', 'Close') : t('Cancelar', 'Cancel')}</button>
          {result && result.preview && result.errors.length === 0 && result.lines.length > 0 && file && (
            <button type="button" className={ui.primary} disabled={busy} onClick={() => run(file.content, false, createCustomers)}>
              {busy ? t('Guardando…', 'Saving…') : t(`Cargar ${result.lines.length} equipos`, `Load ${result.lines.length} units`)}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
