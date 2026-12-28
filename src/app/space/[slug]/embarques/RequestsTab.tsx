'use client';

import { useEffect, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { moneyFormatter, readApiError } from '@/lib/receivables';
import type { AdminRoute } from '@/lib/delivery';
import {
  CHANNEL_LABELS, PICKUP_STATUS_LABELS, formatDay, isAssignable, toTimeInput,
  type CargoRate, type PickupRequest, type PickupRequestList, type PickupStatus, type ServiceZone,
} from '@/lib/embarques';
import { RequestForm } from './RequestForm';
import { card, hint, input, jsonInit, label, outlineBtn, primaryBtn, type Notify } from './ui';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  initial: PickupRequestList | null;
  zones: ServiceZone[];
  rates: CargoRate[];
  routes: AdminRoute[];
  idRequired: boolean;
  notify: Notify;
  onRoutesChange: () => Promise<void>;
  onGoToRates: () => void;
}

const NEW_ROUTE = 'new';
const today = () => new Date().toLocaleDateString('en-CA');

const STATUS_CHIP: Record<PickupStatus, string> = {
  received: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  scheduled: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
  picked_up: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  skipped: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  cancelled: 'bg-surface-muted text-text-muted',
};

// Solicitudes agrupadas por zona de recogida: cargarlas a mano, corregirlas, cotizarlas y convertirlas en paradas.
export function RequestsTab({ slug, currency, initial, zones, rates, routes, idRequired, notify, onRoutesChange, onGoToRates }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const [data, setData] = useState(initial);
  const [filter, setFilter] = useState({ status: '', zoneId: '', date: '' });
  const [editing, setEditing] = useState<PickupRequest | 'new' | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [routeId, setRouteId] = useState('');
  const [newDate, setNewDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const lastLoad = useRef(0);

  const pickupZones = zones.filter((z) => z.purpose === 'pickup');
  const openRoutes = routes.filter((r) => r.status === 'planned' || r.status === 'loading').sort((a, b) => a.routeDate.localeCompare(b.routeDate));
  const items = data?.items ?? [];
  const chosen = items.filter((r) => selected.includes(r.id) && isAssignable(r));
  const byLink = data?.byChannel.link ?? 0;
  const byHand = (data?.byChannel.phone ?? 0) + (data?.byChannel.counter ?? 0) + (data?.byChannel.operator ?? 0);
  const filtering = !!(filter.status || filter.zoneId || filter.date);

  async function reload(f = filter) {
    const turn = ++lastLoad.current;
    const qs = new URLSearchParams();
    if (f.status) qs.set('status', f.status);
    if (f.zoneId) qs.set('zoneId', f.zoneId);
    if (f.date) qs.set('date', f.date);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests?${qs}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('list');
      const next: PickupRequestList = await res.json();
      // Si ya salió otra consulta (cambió el filtro), esta respuesta llega tarde y no debe pisarla.
      if (turn === lastLoad.current) setData(next);
    } catch {
      if (turn === lastLoad.current) notify.error(getText('No se pudieron cargar las solicitudes.', "Couldn't load the requests."));
    }
  }

  // Al volver a esta pestaña del panel la lista puede haber cambiado (llegan por el enlace).
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeFilter(patch: Partial<typeof filter>) {
    const next = { ...filter, ...patch };
    setFilter(next);
    setSelected([]);
    void reload(next);
  }

  async function setStatus(r: PickupRequest, status: 'cancelled' | 'received') {
    const question = status === 'cancelled'
      ? getText(`¿Cancelar la solicitud ${r.displayCode} de ${r.senderName}?`, `Cancel request ${r.displayCode} from ${r.senderName}?`)
      : getText(`¿Sacar ${r.displayCode} de la ruta?`, `Take ${r.displayCode} off the route?`);
    // Reabrir una cancelada no quita nada: no hace falta preguntar.
    if (r.status !== 'cancelled' && !window.confirm(question)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests/${r.id}`, jsonInit('PATCH', { status }));
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo cambiar la solicitud.', "Couldn't change the request.")));
        return;
      }
      notify.success(status === 'cancelled' ? getText('Solicitud cancelada.', 'Request cancelled.') : getText('Quedó sin ruta.', 'It has no route now.'));
      await Promise.all([reload(), onRoutesChange()]);
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function createStops() {
    if (!routeId) {
      notify.error(getText('Elige la ruta.', 'Choose the route.'));
      return;
    }
    setBusy(true);
    try {
      let target = routeId;
      if (routeId === NEW_ROUTE) {
        const [, mm, dd] = newDate.split('-');
        const names = [...new Set(chosen.map((r) => r.pickupZone).filter(Boolean))];
        const name = `${names.length === 1 ? names[0] : getText('Recogida', 'Pickup')} — ${dd}/${mm}`;
        const res = await fetch(`/api/space/${slug}/routes`, jsonInit('POST', { name, routeDate: newDate, vehicleId: null, driverId: null, customerIds: [] }));
        if (!res.ok) {
          notify.error(await readApiError(res, getText('No se pudo crear la ruta.', "Couldn't create the route.")));
          return;
        }
        target = ((await res.json()) as AdminRoute).id;
        // Desde aquí la ruta ya existe: si falla lo que sigue, el reintento usa esta y no crea otra.
        setRouteId(target);
      }
      const res = await fetch(`/api/space/${slug}/routes/${target}/pickup-stops`, jsonInit('POST', { pickupRequestIds: chosen.map((r) => r.id) }));
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudieron crear las paradas.', "Couldn't create the stops.")));
        await Promise.all([reload(), onRoutesChange()]);
        return;
      }
      notify.success(getText(`${chosen.length} ${chosen.length === 1 ? 'parada creada' : 'paradas creadas'}.`, `${chosen.length} ${chosen.length === 1 ? 'stop' : 'stops'} created.`));
      setSelected([]);
      setRouteId('');
      await Promise.all([reload(), onRoutesChange()]);
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (ids: string[], on: boolean) => setSelected(on ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id)));

  if (editing) {
    return (
      <RequestForm
        slug={slug}
        currency={currency}
        zones={zones}
        rates={rates}
        request={editing === 'new' ? null : editing}
        idRequired={idRequired}
        notify={notify}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void reload();
        }}
      />
    );
  }

  const noZone = getText('Sin zona', 'No zone');
  const groups = new Map<string, PickupRequest[]>();
  for (const r of items) groups.set(r.pickupZone ?? noZone, [...(groups.get(r.pickupZone ?? noZone) ?? []), r]);

  const row = (r: PickupRequest) => {
    const day = r.routeDate ?? r.preferredDate;
    const when = [day ? formatDay(day, language) : null, [toTimeInput(r.windowStart), toTimeInput(r.windowEnd)].filter(Boolean).join('–')].filter(Boolean).join(' · ');
    return (
      <li key={r.id} className={`${card} flex gap-3 p-3`}>
        {isAssignable(r) ? (
          <input
            type="checkbox"
            checked={selected.includes(r.id)}
            onChange={(e) => toggle([r.id], e.target.checked)}
            aria-label={getText(`Seleccionar ${r.displayCode}`, `Select ${r.displayCode}`)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-primary"
          />
        ) : (
          <span className="w-5 shrink-0" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words text-sm font-semibold">{r.senderName}</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CHIP[r.status]}`}>{PICKUP_STATUS_LABELS[r.status][language]}</span>
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-text-secondary">{CHANNEL_LABELS[r.channel][language]}</span>
          </div>
          <p className="mt-0.5 break-words text-xs text-text-secondary">
            {r.displayCode} · {r.senderPhone} · {r.senderAddress}
          </p>
          <p className="mt-1 break-words text-xs text-text-secondary">
            {r.lines.map((l) => `${l.quantity} × ${language === 'en' && l.descriptionEn ? l.descriptionEn : l.description}`).join(', ')}
            {r.destinationZone && ` → ${r.destinationZone}`}
          </p>
          <p className="mt-1 text-xs">
            <strong>{fmt.format(r.estimatedTotal)}</strong>
            {r.needsQuote && <span className="ml-1 font-semibold text-amber-700 dark:text-amber-400">+ {getText('por cotizar', 'to quote')}</span>}
            {when && <span className="text-text-muted"> · {when}</span>}
            {r.routeName && <span className="text-text-muted"> · {r.routeName}</span>}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {r.status !== 'cancelled' && (
              <button type="button" onClick={() => setEditing(r)} disabled={busy} className={outlineBtn}>
                {r.needsQuote && r.status !== 'picked_up' ? getText('Cotizar', 'Quote') : getText('Editar', 'Edit')}
              </button>
            )}
            {r.photoPath && (
              <a href={`/api/space/${slug}/embarques/photo?path=${encodeURIComponent(r.photoPath)}`} target="_blank" rel="noopener noreferrer" className={outlineBtn}>
                {getText('Ver foto', 'View photo')}
              </a>
            )}
            {r.status === 'scheduled' && (
              <button type="button" onClick={() => setStatus(r, 'received')} disabled={busy} className={outlineBtn}>{getText('Sacar de la ruta', 'Take off the route')}</button>
            )}
            {r.status === 'cancelled' ? (
              <button type="button" onClick={() => setStatus(r, 'received')} disabled={busy} className={outlineBtn}>{getText('Reabrir', 'Reopen')}</button>
            ) : (
              r.status !== 'picked_up' && (
                <button type="button" onClick={() => setStatus(r, 'cancelled')} disabled={busy} className={outlineBtn}>{getText('Cancelar', 'Cancel')}</button>
              )
            )}
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className={chosen.length > 0 ? 'pb-60 xl:pb-32' : ''}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <dl className="flex gap-6">
          <div>
            <dt className={hint}>{getText('Por enlace', 'By link')}</dt>
            <dd className="text-xl font-bold">{byLink}</dd>
          </div>
          <div>
            <dt className={hint}>{getText('Cargadas a mano', 'Added by hand')}</dt>
            <dd className="text-xl font-bold">{byHand}</dd>
          </div>
        </dl>
        <button type="button" onClick={() => setEditing('new')} className={primaryBtn}>+ {getText('Cargar a nombre de un cliente', 'Add for a customer')}</button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className={label}>
          {getText('Estado', 'Status')}
          <select value={filter.status} onChange={(e) => changeFilter({ status: e.target.value })} className={`${input} mt-1`}>
            <option value="">{getText('Todos', 'All')}</option>
            {(Object.keys(PICKUP_STATUS_LABELS) as PickupStatus[]).map((s) => (<option key={s} value={s}>{PICKUP_STATUS_LABELS[s][language]}</option>))}
          </select>
        </label>
        <label className={label}>
          {getText('Zona', 'Zone')}
          <select value={filter.zoneId} onChange={(e) => changeFilter({ zoneId: e.target.value })} className={`${input} mt-1`}>
            <option value="">{getText('Todas', 'All')}</option>
            {pickupZones.map((z) => (<option key={z.id} value={z.id}>{language === 'en' && z.nameEn ? z.nameEn : z.name}</option>))}
          </select>
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          {getText('Fecha', 'Date')}
          <input type="date" value={filter.date} onChange={(e) => changeFilter({ date: e.target.value })} className={`${input} mt-1`} />
        </label>
      </div>

      {data === null ? (
        <p className="mt-6 text-sm text-text-muted">{getText('Cargando…', 'Loading…')}</p>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-text-muted">
            {filtering
              ? getText('Ninguna solicitud con esos filtros.', 'No requests match those filters.')
              : getText('Aún no hay solicitudes. Carga la primera de una llamada o comparte el enlace de una ruta.', 'No requests yet. Add the first one from a call, or share a route’s link.')}
          </p>
          {!filtering && rates.length === 0 && (
            <button type="button" onClick={onGoToRates} className={`${outlineBtn} mt-3`}>{getText('Primero crea tus tarifas', 'Create your rates first')}</button>
          )}
        </div>
      ) : (
        [...groups].map(([zone, list]) => {
          const ids = list.filter(isAssignable).map((r) => r.id);
          const all = ids.length > 0 && ids.every((id) => selected.includes(id));
          return (
            <section key={zone} className="mt-6">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{zone} <span className="font-normal text-text-muted">({list.length})</span></h2>
                {ids.length > 0 && (
                  <button type="button" onClick={() => toggle(ids, !all)} className="py-1 text-xs font-semibold text-brand-primary">
                    {all ? getText('Quitar selección', 'Clear selection') : getText(`Seleccionar sin ruta (${ids.length})`, `Select without route (${ids.length})`)}
                  </button>
                )}
              </div>
              <ul className="space-y-2">{list.map(row)}</ul>
            </section>
          );
        })
      )}

      {/* En pantallas angostas deja libre abajo el sitio del botón flotante de ayuda, que si no tapa "Crear paradas". */}
      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-elevated p-3 pb-20 xl:pb-3 lg:left-[var(--space-sidebar-w,15rem)]">
          <div className="mx-auto flex max-w-3xl flex-wrap items-end gap-2">
            <label className={`${label} min-w-0 flex-1 basis-44`}>
              {getText(`${chosen.length} ${chosen.length === 1 ? 'seleccionada' : 'seleccionadas'} · poner en`, `${chosen.length} selected · add to`)}
              <select value={routeId} onChange={(e) => setRouteId(e.target.value)} className={`${input} mt-1`}>
                <option value="">{getText('Elige la ruta', 'Choose the route')}</option>
                {openRoutes.map((r) => (<option key={r.id} value={r.id}>{r.name} · {formatDay(r.routeDate, language)}</option>))}
                <option value={NEW_ROUTE}>{getText('+ Ruta nueva', '+ New route')}</option>
              </select>
            </label>
            {routeId === NEW_ROUTE && (
              <label className={label}>
                {getText('Fecha', 'Date')}
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={`${input} mt-1`} />
              </label>
            )}
            <button type="button" onClick={createStops} disabled={busy || (routeId === NEW_ROUTE && !newDate)} className={primaryBtn}>
              {busy ? getText('Creando…', 'Creating…') : getText('Crear paradas', 'Create stops')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
