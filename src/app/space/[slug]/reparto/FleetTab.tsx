'use client';

// Flota (R2 de Rutas y flota): cargas de combustible (cada una crea su gasto en Gastos y utilidad, una sola vez) y la
// rentabilidad por ruta, chofer o vehículo. El costo y el ingreso los calcula el API al pedirlos.
import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDate, readApiError } from '@/lib/receivables';
import type { Vehicle } from '@/lib/delivery';
import { downloadCsv, safeHttps, toCsv, type FuelEntry, type Profitability } from '@/lib/fleet';

interface Props {
  slug: string;
  vehicles: Vehicle[];
  notify: { success: (m: string) => void; error: (m: string) => void };
}

const day = (offset = 0) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA');

export function FleetTab({ slug, vehicles, notify }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [by, setBy] = useState<'route' | 'driver' | 'vehicle'>('route');
  const [unit, setUnit] = useState<'km' | 'mi'>('km');
  const [from, setFrom] = useState(day(-30));
  const [to, setTo] = useState(day());
  const [report, setReport] = useState<Profitability | null | 'error'>(null);
  const [fuel, setFuel] = useState<FuelEntry[]>([]);
  const [form, setForm] = useState<{ vehicleId: string; quantity: string; unit: 'l' | 'gal'; cost: string; odometer: string; vendor: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
  const outlineBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold';
  const money = (v: number) => (report && report !== 'error' ? `${report.currency} ${v.toFixed(2)}` : v.toFixed(2));

  async function loadReport() {
    setReport(null);
    try {
      const qs = new URLSearchParams({ by, unit, from, to });
      const res = await fetch(`/api/space/${slug}/fleet/fleet/profitability?${qs}`, { cache: 'no-store' });
      setReport(res.ok ? await res.json() : 'error');
    } catch {
      setReport('error');
    }
  }

  async function loadFuel() {
    try {
      const res = await fetch(`/api/space/${slug}/fleet/fleet/fuel?${new URLSearchParams({ from, to })}`, { cache: 'no-store' });
      if (res.ok) setFuel(await res.json());
    } catch {
      /* se queda con lo que tiene */
    }
  }

  useEffect(() => {
    void loadReport();
    void loadFuel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [by, unit, from, to]);

  async function addFuel() {
    if (!form) return;
    const quantity = Number(form.quantity);
    const cost = Number(form.cost);
    if (!form.vehicleId || !(quantity > 0) || !(cost > 0)) {
      notify.error(t('Elige el vehículo y escribe cantidad y monto.', 'Pick the vehicle and enter quantity and amount.'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/fleet/vehicles/${form.vehicleId}/fuel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity, totalCost: cost, unit: form.unit, odometer: form.odometer ? Number(form.odometer) : null, vendor: form.vendor || null }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar la carga.', "Couldn't save the fill-up.")));
        return;
      }
      notify.success(t('Carga guardada; ya está en Gastos.', 'Fill-up saved; it is in Expenses.'));
      setForm(null);
      await Promise.all([loadFuel(), loadReport()]);
    } catch {
      notify.error(t('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function removeFuel(f: FuelEntry) {
    if (!window.confirm(t('¿Borrar esta carga? Su gasto también sale de Gastos.', 'Delete this fill-up? Its expense also leaves Expenses.'))) return;
    const res = await fetch(`/api/space/${slug}/fleet/fuel-entries/${f.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res || !res.ok) {
      notify.error(t('No se pudo borrar.', "Couldn't delete."));
      return;
    }
    await Promise.all([loadFuel(), loadReport()]);
  }

  function exportCsv() {
    if (!report || report === 'error') return;
    const u = report.unit;
    const head = [t('Nombre', 'Name'), t('Fecha', 'Date'), t('Vehículo', 'Vehicle'), t('Chofer', 'Driver'), t('Rutas', 'Routes'), `${t('Distancia', 'Distance')} (${u})`,
      t('Combustible', 'Fuel'), t('Otros gastos', 'Other expenses'), t('Tiempo', 'Time'), t('Costo fijo', 'Fixed cost'), t('Costo total', 'Total cost'),
      t('Ingreso', 'Revenue'), t('Margen', 'Margin'), `${t('Costo por', 'Cost per')} ${u}`, t('Costo por parada', 'Cost per stop'), t('Paradas', 'Stops'), t('Hechas', 'Done'), t('Saltadas', 'Skipped')];
    const rows = [...report.rows, report.totals].map((r) => [r.label, r.routeDate ?? '', r.vehicle ?? '', r.driver ?? '', r.routes, r.distance, r.fuel, r.expenses, r.labor,
      r.fixedCost, r.totalCost, r.revenue, r.margin, r.costPerDistance, r.costPerStop, r.stops, r.stopsDone, r.stopsSkipped]);
    downloadCsv(`rentabilidad-${report.by}-${from}-${to}.csv`, toCsv([head, ...rows]));
  }

  const rep = report && report !== 'error' ? report : null;

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-base font-semibold">{t('Rentabilidad', 'Profitability')}</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          <select className={input} aria-label={t('Ver por', 'View by')} value={by} onChange={(e) => setBy(e.target.value as typeof by)}>
            <option value="route">{t('Por ruta', 'By route')}</option>
            <option value="driver">{t('Por chofer', 'By driver')}</option>
            <option value="vehicle">{t('Por vehículo', 'By vehicle')}</option>
          </select>
          <input className={input} type="date" aria-label={t('Desde', 'From')} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className={input} type="date" aria-label={t('Hasta', 'To')} value={to} onChange={(e) => setTo(e.target.value)} />
          <select className={input} aria-label={t('Unidad', 'Unit')} value={unit} onChange={(e) => setUnit(e.target.value as 'km' | 'mi')}>
            <option value="km">km</option>
            <option value="mi">{t('millas', 'miles')}</option>
          </select>
        </div>
        {report === null ? (
          <p className="mt-3 text-xs text-gray-500">{t('Calculando…', 'Calculating…')}</p>
        ) : report === 'error' ? (
          <p className="mt-3 text-xs text-red-600">{t('No se pudo calcular.', "Couldn't calculate.")}</p>
        ) : report.rows.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500 dark:text-neutral-400">{t('No hay rutas en curso o cerradas en esas fechas.', 'No routes in progress or closed in those dates.')}</p>
        ) : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
              {[
                [t('Ingreso', 'Revenue'), money(report.totals.revenue)],
                [t('Costo', 'Cost'), money(report.totals.totalCost)],
                [t('Margen', 'Margin'), money(report.totals.margin)],
                [`${t('Costo por', 'Cost per')} ${report.unit}`, report.totals.costPerDistance != null ? money(report.totals.costPerDistance) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-50 p-2 dark:bg-neutral-900">
                  <dt className="text-[11px] text-gray-500 dark:text-neutral-400">{label}</dt>
                  <dd className="mt-0.5 text-sm font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            {report.totals.routesWithoutOdometer > 0 && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                {report.totals.routesWithoutOdometer} {t('ruta(s) sin odómetro: no entran al costo por distancia.', 'route(s) without odometer: left out of cost per distance.')}
              </p>
            )}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-gray-500 dark:text-neutral-400">
                  <tr>
                    <th className="py-1 pr-2">{by === 'route' ? t('Ruta', 'Route') : by === 'driver' ? t('Chofer', 'Driver') : t('Vehículo', 'Vehicle')}</th>
                    <th className="py-1 pr-2 text-right">{report.unit}</th>
                    <th className="py-1 pr-2 text-right">{t('Combustible', 'Fuel')}</th>
                    <th className="py-1 pr-2 text-right">{t('Otros', 'Other')}</th>
                    <th className="py-1 pr-2 text-right">{t('Tiempo', 'Time')}</th>
                    <th className="py-1 pr-2 text-right">{t('Ingreso', 'Revenue')}</th>
                    <th className="py-1 pr-2 text-right">{t('Margen', 'Margin')}</th>
                    <th className="py-1 text-right">{t('Paradas', 'Stops')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.key ?? r.label} className="border-t border-gray-100 dark:border-neutral-800">
                      <td className="py-1.5 pr-2">
                        <span className="font-medium">{r.label}</span>
                        {by === 'route' && r.routeDate && <span className="block text-gray-500 dark:text-neutral-400">{formatDate(r.routeDate)}{r.driver ? ` · ${r.driver}` : ''}</span>}
                      </td>
                      <td className="py-1.5 pr-2 text-right">{r.distance ?? '—'}</td>
                      <td className="py-1.5 pr-2 text-right">{r.fuel.toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{(r.expenses + r.fixedCost).toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{r.labor.toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{r.revenue.toFixed(2)}</td>
                      <td className={`py-1.5 pr-2 text-right font-semibold ${r.margin < 0 ? 'text-red-600 dark:text-red-400' : ''}`}>{r.margin.toFixed(2)}</td>
                      <td className="py-1.5 text-right">{r.stopsDone}/{r.stops}{r.stopsSkipped > 0 ? ` (${r.stopsSkipped} ${t('saltadas', 'skipped')})` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={exportCsv} className={`${outlineBtn} mt-3`}>{t('Descargar CSV', 'Download CSV')}</button>
          </>
        )}
        <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
          {t(
            'Costo = combustible + gastos de la ruta + tiempo del equipo (ponche dentro de la ruta por su tarifa) + costo fijo por distancia. Ingreso = pedidos entregados sin impuesto + lo entregado o recogido en ruta.',
            'Cost = fuel + route expenses + crew time (clock-ins during the route at their rate) + fixed cost per distance. Revenue = delivered orders before tax + what was delivered or picked up on the route.',
          )}
        </p>
      </section>

      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('Combustible', 'Fuel')}</h2>
          {!form && vehicles.some((v) => v.isActive) && (
            <button type="button" onClick={() => setForm({ vehicleId: vehicles.find((v) => v.isActive)?.id ?? '', quantity: '', unit: 'l', cost: '', odometer: '', vendor: '' })} className={outlineBtn}>
              {t('Registrar carga', 'Log fill-up')}
            </button>
          )}
        </div>
        {form && (
          <div className="mt-2 space-y-2 rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
            <div className="grid gap-2 sm:grid-cols-3">
              <select className={input} aria-label={t('Vehículo', 'Vehicle')} value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
                {vehicles.filter((v) => v.isActive).map((v) => (
                  <option key={v.id} value={v.id}>{v.name ? `${v.name} · ${v.plate}` : v.plate}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input className={input} type="number" inputMode="decimal" min="0" step="0.01" placeholder={t('Cantidad', 'Quantity')} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
                <select className={`${input} !w-24`} aria-label={t('Unidad', 'Unit')} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as 'l' | 'gal' })}>
                  <option value="l">{t('litros', 'liters')}</option>
                  <option value="gal">{t('galones', 'gallons')}</option>
                </select>
              </div>
              <input className={input} type="number" inputMode="decimal" min="0" step="0.01" placeholder={t('Monto pagado', 'Amount paid')} value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              <input className={input} type="number" inputMode="decimal" min="0" step="0.1" placeholder={t('Odómetro (opcional)', 'Odometer (optional)')} value={form.odometer} onChange={(e) => setForm({ ...form, odometer: e.target.value })} />
              <input className={input} placeholder={t('Estación (opcional)', 'Station (optional)')} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => setForm(null)} className={outlineBtn}>{t('Cancelar', 'Cancel')}</button>
              <button type="button" disabled={busy} onClick={addFuel} className="rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}>
                {busy ? t('Guardando…', 'Saving…') : t('Guardar carga', 'Save fill-up')}
              </button>
            </div>
          </div>
        )}
        {fuel.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500 dark:text-neutral-400">{t('Sin cargas en esas fechas.', 'No fill-ups in those dates.')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {fuel.map((f) => (
              <li key={f.id} className="flex items-center gap-2 rounded-xl bg-gray-50 p-2 text-sm dark:bg-neutral-900">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">
                    {f.vehiclePlate} · {f.quantity} {f.unit === 'gal' ? t('gal', 'gal') : 'l'} · {rep ? rep.currency : ''} {f.totalCost.toFixed(2)}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-neutral-400">
                    {formatDate(f.filledAt)}{f.routeName ? ` · ${f.routeName}` : ''}{f.teamMemberName ? ` · ${f.teamMemberName}` : ''}{f.odometer != null ? ` · ${f.odometer}` : ''}
                    {safeHttps(f.receiptUrl) && (
                      <a href={safeHttps(f.receiptUrl)!} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold underline">{t('Recibo', 'Receipt')}</a>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => removeFuel(f)} className={outlineBtn}>{t('Borrar', 'Delete')}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
