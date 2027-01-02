'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { Modal } from '@/components/ui/Modal';
import {
  equipApi,
  formatDay,
  money,
  searchCustomers,
  todayIso,
  ui,
  type AssetPage,
  type AssetRow,
  type CustomerLite,
  type CustomerSite,
  type Rental,
  type RentalPeriod,
} from '@/lib/equipment';
import { buttonClasses } from '@/components/ds/Button';

const STATUS_LABEL: Record<string, { es: string; en: string }> = {
  active: { es: 'Activa', en: 'Active' },
  ended: { es: 'Terminada', en: 'Ended' },
  canceled: { es: 'Anulada', en: 'Canceled' },
};

// Rentas: lo que está por facturar (un periodo cerrado = una factura), rentas activas y terminadas, crear, terminar y anular.
export function RentalsPanel({ slug, canManage }: { slug: string; canManage: boolean }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [unbilled, setUnbilled] = useState<RentalPeriod[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [billing, setBilling] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [ending, setEnding] = useState<Rental | null>(null);

  const key = (p: RentalPeriod) => `${p.assetRentalId}|${p.periodStart}`;

  const load = useCallback(async () => {
    try {
      const [r, u] = await Promise.all([
        equipApi<Rental[]>(slug, 'asset-rentals'),
        equipApi<RentalPeriod[]>(slug, 'asset-rentals/unbilled'),
      ]);
      setRentals(r);
      setUnbilled(u);
      setPicked(new Set(u.filter((p) => !p.isDemo).map(key)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  const bill = async () => {
    setBilling(true);
    setError(null);
    try {
      const periods = unbilled.filter((p) => picked.has(key(p))).map((p) => ({ assetRentalId: p.assetRentalId, periodStart: p.periodStart }));
      const done = await equipApi<unknown[]>(slug, 'asset-rentals/bill', 'POST', { periods });
      setMessage(t(`${done.length} factura(s) creadas en Cuentas por cobrar.`, `${done.length} invoice(s) created in Receivables.`));
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBilling(false);
    }
  };

  const cancel = async (r: Rental) => {
    if (!window.confirm(t('¿Anular esta renta? El equipo vuelve a bodega como si no hubiera salido.', 'Cancel this rental? The unit goes back to the warehouse as if it never left.'))) return;
    try {
      await equipApi(slug, `asset-rentals/${r.id}/cancel`, 'POST', {});
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const active = rentals.filter((r) => r.status === 'active');
  const past = rentals.filter((r) => r.status !== 'active').slice(0, 30);

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">{message}</p>}

      <section className={ui.card}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t('Por facturar', 'To invoice')} ({unbilled.length})</h3>
          {canManage && unbilled.length > 0 && (
            <button type="button" className={ui.primary} onClick={bill} disabled={billing || picked.size === 0}>
              {billing ? t('Facturando…', 'Invoicing…') : t(`Facturar ${picked.size}`, `Invoice ${picked.size}`)}
            </button>
          )}
        </div>
        {unbilled.length === 0 ? <p className={ui.muted}>{t('Nada por facturar: cada periodo cerrado aparece aquí.', 'Nothing to invoice: each closed period shows up here.')}</p> : (
          <ul className="space-y-1 text-sm">
            {unbilled.map((p) => (
              <li key={key(p)} className="flex items-center gap-2">
                {canManage && (
                  <input type="checkbox" checked={picked.has(key(p))} disabled={p.isDemo}
                    title={p.isDemo ? t('Ejemplo: no se factura', 'Sample: not invoiced') : undefined}
                    onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(key(p)); else n.delete(key(p)); return n; })} />
                )}
                <span className="flex-1">{p.customerName} · {p.assetLabel} · {formatDay(p.periodStart, language)}–{formatDay(p.periodEnd, language)}{p.prorated ? ` (${t('proporcional', 'prorated')})` : ''}{p.isDemo ? ` · ${t('ejemplo, no se factura', 'sample, not invoiced')}` : ''}</span>
                <span className="font-semibold">{money(p.amount, language)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{t('Rentas activas', 'Active rentals')} ({active.length})</h3>
        {canManage && <button type="button" className={ui.primary} onClick={() => setShowNew(true)}>+ {t('Nueva renta', 'New rental')}</button>}
      </div>
      {active.length === 0 && <p className={ui.muted}>{t('No hay rentas activas.', 'No active rentals.')}</p>}
      {active.map((r) => (
        <div key={r.id} className={`${ui.card} space-y-1 text-sm`}>
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-semibold">{r.assetLabel}{r.isDemo ? ' · demo' : ''}</p>
            <p className="font-semibold">{money(r.rate, language)} / {r.cycle === 'weekly' ? t('semana', 'week') : t('mes', 'month')}</p>
          </div>
          <p>{r.customerName}{r.siteName ? ` · ${r.siteName}` : ''}</p>
          <p className={ui.muted}>
            {t('Desde', 'Since')} {formatDay(r.startsOn, language)}{r.plannedEndOn ? ` · ${t('hasta', 'until')} ${formatDay(r.plannedEndOn, language)}` : ''}
            {r.deposit > 0 ? ` · ${t('Depósito', 'Deposit')} ${money(r.deposit, language)}` : ''}
            {` · ${r.charges.length} ${t('facturados', 'invoiced')}`}{r.unbilledPeriods > 0 ? ` · ${r.unbilledPeriods} ${t('por facturar', 'to invoice')}` : ''}
          </p>
          {canManage && (
            <div className="flex gap-2 pt-1">
              <button type="button" className={ui.secondary} onClick={() => setEnding(r)}>{t('Terminar', 'End')}</button>
              {r.charges.length === 0 && <button type="button" className={buttonClasses('danger-outline', 'sm')} onClick={() => cancel(r)}>{t('Anular', 'Cancel')}</button>}
            </div>
          )}
        </div>
      ))}

      {past.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold">{t('Terminadas y anuladas', 'Ended and canceled')}</h3>
          <ul className="space-y-1 text-sm">
            {past.map((r) => (
              <li key={r.id}>
                {r.assetLabel} · {r.customerName} · {formatDay(r.startsOn, language)}–{formatDay(r.endedOn, language)} · {STATUS_LABEL[r.status]?.[language]}
                {r.depositReturned != null ? ` · ${t('Depósito devuelto', 'Deposit returned')} ${money(r.depositReturned, language)}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showNew && <NewRentalModal slug={slug} onClose={() => setShowNew(false)} onCreated={() => { setShowNew(false); void load(); }} />}
      {ending && <EndRentalModal slug={slug} rental={ending} onClose={() => setEnding(null)} onEnded={() => { setEnding(null); void load(); }} />}
    </div>
  );
}

function NewRentalModal({ slug, onClose, onCreated }: { slug: string; onClose: () => void; onCreated: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [assetQ, setAssetQ] = useState('');
  const [assetId, setAssetId] = useState('');
  const [customers, setCustomers] = useState<CustomerLite[]>([]);
  const [customerQ, setCustomerQ] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [sites, setSites] = useState<CustomerSite[]>([]);
  const [siteId, setSiteId] = useState('');
  const [startsOn, setStartsOn] = useState(todayIso());
  const [plannedEndOn, setPlannedEndOn] = useState('');
  const [rate, setRate] = useState('');
  const [cycle, setCycle] = useState<'monthly' | 'weekly'>('monthly');
  const [deposit, setDeposit] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      equipApi<AssetPage>(slug, `assets?ownership=own&status=in_stock&pageSize=50${assetQ ? `&q=${encodeURIComponent(assetQ)}` : ''}`)
        .then((p) => setAssets(p.items.filter((a) => a.health !== 'out_of_service'))).catch(() => setAssets([]));
    }, 250);
    return () => clearTimeout(id);
  }, [slug, assetQ]);
  useEffect(() => {
    const id = setTimeout(() => { void searchCustomers(slug, customerQ.trim()).then(setCustomers); }, 250);
    return () => clearTimeout(id);
  }, [slug, customerQ]);
  useEffect(() => {
    if (!customerId) { setSites([]); return; }
    equipApi<CustomerSite[]>(slug, `customers/${customerId}/sites`).then((s) => setSites(s.filter((x) => x.isActive))).catch(() => setSites([]));
  }, [slug, customerId]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await equipApi(slug, 'asset-rentals', 'POST', {
        assetId, customerId, customerSiteId: siteId || undefined, startsOn, plannedEndOn: plannedEndOn || undefined,
        rate: Number(rate.replace(',', '.')), cycle, deposit: deposit ? Number(deposit.replace(',', '.')) : 0, notes: notes.trim() || undefined,
      });
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('Nueva renta', 'New rental')} size="md">
      <div className="space-y-3 text-sm">
        <div>
          <label className={ui.label}>{t('Equipo en bodega', 'Unit in the warehouse')}</label>
          <input className={`${ui.input} mb-2`} placeholder={t('Busca por serie o producto', 'Search by serial or product')} value={assetQ} onChange={(e) => setAssetQ(e.target.value)} />
          <select className={ui.input} value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">{t('Elige el equipo', 'Choose the unit')}</option>
            {assets.map((a) => <option key={a.id} value={a.id}>{a.itemName} · {a.serialNumber}</option>)}
          </select>
        </div>
        <div>
          <label className={ui.label}>{t('Cliente', 'Customer')}</label>
          <input className={`${ui.input} mb-2`} placeholder={t('Buscar cliente', 'Search customer')} value={customerQ} onChange={(e) => setCustomerQ(e.target.value)} />
          <select className={ui.input} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setSiteId(''); }}>
            <option value="">{t('Elige el cliente', 'Choose the customer')}</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {customerId && sites.length > 0 && (
          <div>
            <label className={ui.label}>{t('Sede', 'Site')}</label>
            <select className={ui.input} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">{t('Sin sede', 'No site')}</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ui.label}>{t('Desde', 'From')}</label>
            <input type="date" className={ui.input} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Hasta (acordado, opcional)', 'Until (agreed, optional)')}</label>
            <input type="date" className={ui.input} value={plannedEndOn} onChange={(e) => setPlannedEndOn(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Tarifa', 'Rate')}</label>
            <input inputMode="decimal" className={ui.input} value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Ciclo de cobro', 'Billing cycle')}</label>
            <div className="flex gap-2">
              <button type="button" className={cycle === 'monthly' ? ui.chipOn : ui.chip} onClick={() => setCycle('monthly')}>{t('Mensual', 'Monthly')}</button>
              <button type="button" className={cycle === 'weekly' ? ui.chipOn : ui.chip} onClick={() => setCycle('weekly')}>{t('Semanal', 'Weekly')}</button>
            </div>
          </div>
          <div>
            <label className={ui.label}>{t('Depósito recibido', 'Deposit received')}</label>
            <input inputMode="decimal" className={ui.input} value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={ui.label}>{t('Notas', 'Notes')}</label>
          <textarea className={ui.input} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <p className={ui.muted}>{t('Al guardar, el equipo sale de bodega a nombre del cliente y nace la orden de entrega (o de instalación). Se cobra por periodo vencido.', 'On save, the unit leaves the warehouse in the customer name and a delivery (or installation) order is created. Billing is in arrears.')}</p>
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose}>{t('Cancelar', 'Cancel')}</button>
          <button type="button" className={ui.primary} onClick={save} disabled={saving || !assetId || !customerId || !rate}>{saving ? t('Guardando…', 'Saving…') : t('Rentar', 'Rent')}</button>
        </div>
      </div>
    </Modal>
  );
}

function EndRentalModal({ slug, rental, onClose, onEnded }: { slug: string; rental: Rental; onClose: () => void; onEnded: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [endedOn, setEndedOn] = useState(todayIso());
  const [returned, setReturned] = useState(rental.deposit > 0 ? String(rental.deposit) : '');
  const [removal, setRemoval] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await equipApi(slug, `asset-rentals/${rental.id}/end`, 'POST', {
        endedOn, depositReturned: rental.deposit > 0 && returned !== '' ? Number(returned.replace(',', '.')) : undefined, createRemovalOrder: removal,
      });
      onEnded();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('Terminar renta', 'End rental')} size="sm">
      <div className="space-y-3 text-sm">
        <p>{rental.assetLabel} · {rental.customerName}</p>
        <div>
          <label className={ui.label}>{t('Último día que se cobra', 'Last billed day')}</label>
          <input type="date" className={ui.input} value={endedOn} onChange={(e) => setEndedOn(e.target.value)} />
        </div>
        {rental.deposit > 0 && (
          <div>
            <label className={ui.label}>{t(`Depósito devuelto (recibido ${money(rental.deposit, language)})`, `Deposit returned (received ${money(rental.deposit, language)})`)}</label>
            <input inputMode="decimal" className={ui.input} value={returned} onChange={(e) => setReturned(e.target.value)} />
          </div>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={removal} onChange={(e) => setRemoval(e.target.checked)} />
          {t('Crear la orden de retiro (si no, el equipo entra a bodega ya)', 'Create the removal order (otherwise the unit enters the warehouse now)')}
        </label>
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose}>{t('Cancelar', 'Cancel')}</button>
          <button type="button" className={ui.primary} onClick={save} disabled={saving}>{saving ? t('Guardando…', 'Saving…') : t('Terminar', 'End')}</button>
        </div>
      </div>
    </Modal>
  );
}
