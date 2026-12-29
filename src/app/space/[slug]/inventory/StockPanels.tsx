'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDay, stockApi, StockError, type ExpiringLot, type StockSettings, type Supplier } from '@/lib/inventory-units';

type Notify = (kind: 'success' | 'error', message: string) => void;

const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
const chip = 'flex min-h-9 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 px-3 text-xs font-semibold text-gray-600 dark:text-neutral-300 disabled:opacity-40';
const card = 'rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4';
const primary = 'rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const brand = { backgroundColor: 'var(--brand-primary, #045AFE)' };

// Lotes con existencia que vencen dentro de N días (o ya vencieron). Tocar uno abre su producto.
export function ExpiringPanel({ slug, notify, onOpenItem }: { slug: string; notify: Notify; onOpenItem: (itemId: string, itemName: string) => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [days, setDays] = useState(60);
  const [rows, setRows] = useState<ExpiringLot[] | null>(null);

  useEffect(() => {
    let alive = true;
    setRows(null);
    stockApi<ExpiringLot[]>(slug, `inventory-lots/expiring?days=${days}`)
      .then((r) => alive && setRows(r))
      .catch((e) => { if (alive) { setRows([]); notify('error', e instanceof StockError ? e.message : t('No se pudo cargar.', "Couldn't load.")); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, days]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[30, 60, 90, 180].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)}
            className={`${chip} ${days === d ? 'border-brand-primary bg-brand-primary text-white dark:text-white' : ''}`}>
            {t(`${d} días`, `${d} days`)}
          </button>
        ))}
      </div>
      {rows === null && <p className="text-sm text-gray-400">{t('Cargando…', 'Loading…')}</p>}
      {rows?.length === 0 && (
        <p className="text-sm text-gray-400 dark:text-neutral-500">
          {t(`Nada vence en los próximos ${days} días.`, `Nothing expires in the next ${days} days.`)}
        </p>
      )}
      {rows?.map((r) => (
        <button key={r.lotId} type="button" onClick={() => onOpenItem(r.inventoryItemId, r.itemName)} className={`${card} flex w-full items-center justify-between gap-3 text-left`}>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{r.itemName}</p>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {t('Lote', 'Lot')} {r.lotNumber} · {t(`${r.quantityOnHand} en existencia`, `${r.quantityOnHand} on hand`)}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            r.expired ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400'
              : r.daysToExpiry <= 30 ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                : 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
            {r.expired ? t('Vencido', 'Expired') : formatDay(r.expiresAt, language)}
          </span>
        </button>
      ))}
    </div>
  );
}

const emptySupplier = { name: '', rnc: '', phone: '', email: '', notes: '' };

// Proveedores: alta y edición. Se eligen al registrar una recepción.
export function SuppliersPanel({ slug, notify }: { slug: string; notify: Notify }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [list, setList] = useState<Supplier[] | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState(emptySupplier);
  const [saving, setSaving] = useState(false);

  async function load() {
    try { setList(await stockApi<Supplier[]>(slug, 'suppliers')); }
    catch (e) { setList([]); notify('error', e instanceof StockError ? e.message : t('No se pudo cargar.', "Couldn't load.")); }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function save(active = true) {
    setSaving(true);
    try {
      const body = { name: form.name.trim(), rnc: form.rnc || null, phone: form.phone || null, email: form.email || null, notes: form.notes || null, isActive: active };
      if (editing === 'new') await stockApi<Supplier>(slug, 'suppliers', 'POST', body);
      else await stockApi<Supplier>(slug, `suppliers/${editing}`, 'PUT', body);
      setEditing(null);
      await load();
      notify('success', t('Proveedor guardado.', 'Supplier saved.'));
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo guardar.', "Couldn't save."));
    } finally {
      setSaving(false);
    }
  }

  const fields: { key: keyof typeof emptySupplier; es: string; en: string }[] = [
    { key: 'name', es: 'Nombre', en: 'Name' },
    { key: 'rnc', es: 'RNC o Tax ID', en: 'Tax ID' },
    { key: 'phone', es: 'Teléfono', en: 'Phone' },
    { key: 'email', es: 'Correo', en: 'Email' },
    { key: 'notes', es: 'Notas', en: 'Notes' },
  ];

  return (
    <div className="space-y-3">
      <button type="button" className={primary} style={brand} onClick={() => { setForm(emptySupplier); setEditing('new'); }}>
        {t('+ Proveedor', '+ Supplier')}
      </button>
      {editing && (
        <div className={`${card} space-y-2`}>
          <div className="grid gap-2 sm:grid-cols-2">
            {fields.map((f) => (
              <label key={f.key} className="text-xs text-gray-500 dark:text-neutral-400">
                {t(f.es, f.en)}
                <input value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className={`mt-1 ${input}`} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving || !form.name.trim()} onClick={() => save(true)} className={primary} style={brand}>
              {saving ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}
            </button>
            {editing !== 'new' && (
              <button type="button" disabled={saving} onClick={() => save(false)} className={chip}>{t('Desactivar', 'Deactivate')}</button>
            )}
            <button type="button" onClick={() => setEditing(null)} className="text-xs text-gray-400 underline">{t('Cancelar', 'Cancel')}</button>
          </div>
        </div>
      )}
      {list === null && <p className="text-sm text-gray-400">{t('Cargando…', 'Loading…')}</p>}
      {list?.length === 0 && <p className="text-sm text-gray-400 dark:text-neutral-500">{t('Todavía no hay proveedores.', 'No suppliers yet.')}</p>}
      {list?.map((s) => (
        <button key={s.id} type="button" className={`${card} flex w-full items-center justify-between gap-3 text-left ${s.isActive ? '' : 'opacity-60'}`}
          onClick={() => { setForm({ name: s.name, rnc: s.rnc ?? '', phone: s.phone ?? '', email: s.email ?? '', notes: s.notes ?? '' }); setEditing(s.id); }}>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{s.name}</p>
            <p className="truncate text-xs text-gray-500 dark:text-neutral-400">{[s.rnc, s.phone, s.email].filter(Boolean).join(' · ') || '—'}</p>
          </div>
          <span className="shrink-0 text-xs text-gray-400">
            {!s.isActive ? t('Inactivo', 'Inactive') : s.isDemo ? t('Ejemplo', 'Sample') : ''}
          </span>
        </button>
      ))}
    </div>
  );
}

// Ajustes del negocio para lotes: días de aviso antes de vencer y días antes de dejar de vender.
export function StockSettingsPanel({ slug, notify }: { slug: string; notify: Notify }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [alert, setAlert] = useState('');
  const [removal, setRemoval] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    stockApi<StockSettings>(slug, 'inventory-settings')
      .then((s) => { setAlert(String(s.expiryAlertDays)); setRemoval(String(s.removalDays)); })
      .catch(() => undefined);
  }, [slug]);

  async function save() {
    setSaving(true);
    try {
      await stockApi<StockSettings>(slug, 'inventory-settings', 'PUT', {
        expiryAlertDays: Math.max(0, Number(alert) || 0),
        removalDays: Math.max(0, Number(removal) || 0),
      });
      notify('success', t('Ajustes guardados.', 'Settings saved.'));
    } catch (e) {
      notify('error', e instanceof StockError ? e.message : t('No se pudo guardar.', "Couldn't save."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`${card} space-y-3`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Avisar cuántos días antes de vencer', 'Warn how many days before expiry')}
          <input type="number" min={0} max={730} value={alert} onChange={(e) => setAlert(e.target.value)} className={`mt-1 ${input}`} />
          <span className="mt-1 block">{t('Llega un resumen diario a las 7:00 a la campana, al teléfono y al correo de avisos. 0 = solo al vencer.', 'A daily summary arrives at 7:00 in the bell, on your phone and at your notification email. 0 = only once expired.')}</span>
        </label>
        <label className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Dejar de vender cuántos días antes de vencer', 'Stop selling how many days before expiry')}
          <input type="number" min={0} max={730} value={removal} onChange={(e) => setRemoval(e.target.value)} className={`mt-1 ${input}`} />
          <span className="mt-1 block">{t('Ese lote ya no sale en la tienda ni en el punto de venta. Lo vencido nunca se vende.', 'That lot no longer sells in the store or the POS. Expired stock never sells.')}</span>
        </label>
      </div>
      <p className="text-xs text-gray-500 dark:text-neutral-400">
        {t('Cada producto puede tener sus propios días en su ficha de lotes.', 'Each product can have its own days in its lots sheet.')}
      </p>
      <button type="button" onClick={save} disabled={saving} className={primary} style={brand}>
        {saving ? t('Guardando…', 'Saving…') : t('Guardar ajustes', 'Save settings')}
      </button>
    </div>
  );
}
