'use client';

// Bandeja de solicitudes: agrupadas por zona, con canal y estado. Se marcan las que van juntas y se convierten en paradas
// de una ruta que ya existe o de una nueva.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDate, moneyFormatter, readApiError } from '@/lib/receivables';
import type { AdminRoute } from '@/lib/delivery';
import { CHANNEL_LABELS, formatWindow, privatePhotoHref, type CargoRate, type PickupRequest, type PickupRequestList, type PickupStatus, type ServiceZone } from '@/lib/embarques';
import { RequestForm } from './RequestForm';
import { amberChip, chip, greenChip, input, label, mutedChip, panel, primaryBtn, smallBtn, type Notify } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  initial: PickupRequestList | null;
  zones: ServiceZone[];
  rates: CargoRate[];
  idRequired: boolean;
  routes: AdminRoute[];
  notify: Notify;
  onRoutesChange: () => Promise<void>;
}

type View = 'pending' | 'routed' | 'cancelled' | 'all';
const NEW_ROUTE = 'new';
const today = () => new Date().toLocaleDateString('en-CA');
const canAssign = (r: PickupRequest) => r.status === 'received' || r.status === 'skipped';

export function RequestsTab({ slug, currency, initial, zones, rates, idRequired, routes, notify, onRoutesChange }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const fmt = moneyFormatter(currency);
  const [view, setView] = useState<View>('pending');
  const [zoneId, setZoneId] = useState('');
  const [date, setDate] = useState('');
  const [list, setList] = useState(initial);
  const [failed, setFailed] = useState(initial === null);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<PickupRequest | 'new' | null>(null);
  // En el orden en que se marcan: así se numeran las paradas.
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [newRoute, setNewRoute] = useState({ name: '', date: today() });
  const [busy, setBusy] = useState(false);

  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    const q = new URLSearchParams();
    if (view === 'pending') q.set('hasRoute', 'false');
    if (view === 'routed') q.set('hasRoute', 'true');
    if (view === 'cancelled') q.set('status', 'cancelled');
    if (zoneId) q.set('zoneId', zoneId);
    if (date) q.set('date', date);
    setLoading(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests?${q}`, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data: PickupRequestList = await res.json();
      if (turn !== latest.current) return; // llegó tarde: ya se pidió otro filtro
      setList(data);
      setFailed(false);
      setSelected((prev) => prev.filter((id) => data.items.some((r) => r.id === id && canAssign(r))));
    } catch {
      if (turn === latest.current) setFailed(true);
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, [slug, view, zoneId, date]);

  // La primera carga con el filtro inicial ya vino del servidor.
  const skipFirst = useRef(initial !== null);
  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    void load();
  }, [load]);

  const items = useMemo(() => list?.items ?? [], [list]);
  const zoneName = useCallback((id: string | null, fallback: string | null) => {
    const z = zones.find((x) => x.id === id);
    return z ? (language === 'en' ? z.nameEn || z.name : z.name) : (fallback ?? (language === 'en' ? 'No zone' : 'Sin zona'));
  }, [zones, language]);
  const groups = useMemo(() => {
    const map = new Map<string, { name: string; items: PickupRequest[] }>();
    for (const r of items) {
      const key = r.pickupZoneId ?? '';
      if (!map.has(key)) map.set(key, { name: zoneName(r.pickupZoneId, r.pickupZone), items: [] });
      map.get(key)!.items.push(r);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [items, zoneName]);

  const byLink = list?.byChannel.link ?? 0;
  const byHand = (list?.byChannel.phone ?? 0) + (list?.byChannel.counter ?? 0) + (list?.byChannel.operator ?? 0);
  const openRoutes = useMemo(
    () => routes.filter((r) => r.status === 'planned' || r.status === 'loading').sort((a, b) => a.routeDate.localeCompare(b.routeDate)),
    [routes],
  );
  // Si todas llegaron por el enlace de la misma ruta, esa es la que se propone.
  const suggested = useMemo(() => {
    const ids = new Set(items.filter((r) => selected.includes(r.id)).map((r) => r.deliveryRouteId));
    const only = ids.size === 1 ? [...ids][0] : null;
    return only && openRoutes.some((r) => r.id === only) ? only : '';
  }, [items, selected, openRoutes]);
  const targetId = target || suggested || (openRoutes.length === 0 ? NEW_ROUTE : '');

  const statusChip = (s: PickupStatus) => {
    const map: Record<PickupStatus, [string, string]> = {
      received: [mutedChip, getText('Sin ruta', 'No route')],
      scheduled: [`${chip} bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300`, getText('En ruta', 'On a route')],
      picked_up: [greenChip, getText('Recogida', 'Picked up')],
      skipped: [amberChip, getText('No se recogió', 'Not picked up')],
      cancelled: [mutedChip, getText('Cancelada', 'Cancelled')],
    };
    const [cls, text] = map[s] ?? [mutedChip, s];
    return <span className={cls}>{text}</span>;
  };
  const describe = (l: PickupRequest['lines'][number]) =>
    `${l.quantity} × ${language === 'en' ? l.descriptionEn || l.description : l.description}`;

  async function createStops() {
    if (selected.length === 0) return;
    if (!targetId) {
      notify.error(getText('Elige la ruta.', 'Choose the route.'));
      return;
    }
    if (targetId === NEW_ROUTE && (!newRoute.name.trim() || !newRoute.date)) {
      notify.error(getText('Ponle nombre y fecha a la ruta nueva.', 'Give the new route a name and a date.'));
      return;
    }
    setBusy(true);
    try {
      let routeId = targetId;
      if (targetId === NEW_ROUTE) {
        const res = await fetch(`/api/space/${slug}/routes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newRoute.name.trim(), routeDate: newRoute.date, vehicleId: null, driverId: null, customerIds: [] }),
        });
        if (!res.ok) {
          notify.error(await readApiError(res, getText('No se pudo crear la ruta.', "Couldn't create the route.")));
          return;
        }
        routeId = (await res.json()).id;
        // Si lo que sigue falla, el reintento usa esta misma ruta en vez de crear otra.
        setTarget(routeId);
        await onRoutesChange();
      }
      const res = await fetch(`/api/space/${slug}/routes/${routeId}/pickup-stops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickupRequestIds: selected }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudieron crear las paradas.', "Couldn't create the stops.")));
        await load();
        return;
      }
      const n = selected.length;
      notify.success(getText(`${n} ${n === 1 ? 'parada creada' : 'paradas creadas'}. Asigna chofer y camión en Rutas.`, `${n} ${n === 1 ? 'stop' : 'stops'} created. Assign driver and truck in Routes.`));
      setSelected([]);
      setTarget('');
      setNewRoute({ name: '', date: today() });
      await Promise.all([load(), onRoutesChange()]);
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(r: PickupRequest, status: 'received' | 'cancelled') {
    const question = status === 'cancelled'
      ? getText(`¿Cancelar la solicitud ${r.displayCode}?`, `Cancel request ${r.displayCode}?`)
      : getText(`¿Sacar ${r.displayCode} de la ruta "${r.routeName}"?`, `Take ${r.displayCode} off the route "${r.routeName}"?`);
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/embarques/pickup-requests/${r.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo cambiar la solicitud.', "Couldn't change the request.")));
        return;
      }
      notify.success(status === 'cancelled' ? getText('Solicitud cancelada.', 'Request cancelled.') : getText('Solicitud de vuelta en el grupo.', 'Request back in the group.'));
      await Promise.all([load(), onRoutesChange()]);
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const row = (title: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs text-text-muted">{title}</dt>
      <dd className="break-words text-sm">{value}</dd>
    </div>
  );

  function renderRequest(r: PickupRequest) {
    const open = openId === r.id;
    const window_ = formatWindow(r.windowStart, r.windowEnd, language === 'en' ? 'en' : 'es');
    const day = r.routeDate ?? r.preferredDate;
    return (
      <li key={r.id} className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-start">
          {canAssign(r) && (
            <label className="flex min-h-14 w-11 shrink-0 cursor-pointer items-start justify-center pt-5">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--brand-primary)]"
                checked={selected.includes(r.id)}
                onChange={(e) => setSelected((prev) => (e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))}
                aria-label={getText(`Marcar ${r.displayCode}`, `Select ${r.displayCode}`)}
              />
            </label>
          )}
          <button type="button" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open} className={`min-w-0 flex-1 py-3 pr-4 text-left ${canAssign(r) ? '' : 'pl-4'}`}>
            <span className="flex flex-wrap items-center gap-2">
              <span className="break-words text-sm font-semibold">{r.senderName}</span>
              <span className={mutedChip}>{getText(CHANNEL_LABELS[r.channel].es, CHANNEL_LABELS[r.channel].en)}</span>
              {statusChip(r.status)}
              {r.photoPath && <span aria-label={getText('Tiene foto', 'Has a photo')}>📷</span>}
            </span>
            <span className="mt-1 block break-words text-sm text-text-secondary">{r.lines.map(describe).join(', ')}</span>
            <span className="mt-1 flex flex-wrap gap-x-2 text-xs text-text-muted">
              <span>{r.displayCode}</span>
              <span>→ {zoneName(r.destinationZoneId, r.destinationZone)}</span>
              {day && <span>{formatDate(day)}</span>}
              {r.routeName && <span>{r.status === 'received' ? getText('Llegó por', 'Came from') : getText('Ruta', 'Route')} {r.routeName}</span>}
            </span>
          </button>
          <div className="shrink-0 py-3 pr-4 text-right">
            <p className="text-sm font-bold">{fmt.format(r.estimatedTotal)}</p>
            <p className="text-[11px] text-text-muted">{getText('estimado', 'estimate')}</p>
            {r.needsQuote && <span className={`${amberChip} mt-1`}>{getText('Falta cotizar', 'Needs a quote')}</span>}
          </div>
        </div>
        {open && (
          <div className="space-y-4 border-t border-border p-4">
            <dl className="grid gap-3 sm:grid-cols-2">
              {row(getText('Dirección de recogida', 'Pickup address'), r.senderAddress)}
              {row(getText('Teléfono', 'Phone'), <a href={`tel:${r.senderPhone.replace(/[^\d+]/g, '')}`} className="font-semibold text-brand-primary underline">{r.senderPhone}</a>)}
              {r.senderEmail && row(getText('Correo', 'Email'), r.senderEmail)}
              {(day || window_) && row(getText('Cuándo', 'When'), [day ? formatDate(day) : null, window_].filter(Boolean).join(' · '))}
              {row(getText('Recibe', 'Recipient'), [r.recipientName, r.recipientPhone].filter(Boolean).join(' · '))}
              {row(getText('Cédula de quien recibe', 'Recipient ID'), r.recipientIdNumber ?? <span className="text-amber-700 dark:text-amber-400">{getText('Falta', 'Missing')}</span>)}
            </dl>
            <ul className="space-y-1 rounded-xl bg-surface-elevated p-3 text-sm">
              {r.lines.map((l) => (
                <li key={l.id} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{describe(l)}</span>
                  <span className="shrink-0">{l.unitPrice === null ? getText('por cotizar', 'to be quoted') : fmt.format(l.unitPrice * l.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              {r.status !== 'cancelled' && (
                <button type="button" onClick={() => { setEditing(r); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={smallBtn}>
                  {r.needsQuote && r.status !== 'picked_up' ? getText('Cotizar o editar', 'Quote or edit') : getText('Editar', 'Edit')}
                </button>
              )}
              {r.photoPath && (
                <a href={privatePhotoHref(slug, r.photoPath)} target="_blank" rel="noopener noreferrer" className={`${smallBtn} inline-flex items-center`}>{getText('Ver foto', 'View photo')}</a>
              )}
              {r.status === 'scheduled' && <button type="button" disabled={busy} onClick={() => setStatus(r, 'received')} className={smallBtn}>{getText('Sacar de la ruta', 'Take off the route')}</button>}
              {r.status !== 'cancelled' && r.status !== 'picked_up' && (
                <button type="button" disabled={busy} onClick={() => setStatus(r, 'cancelled')} className={`${smallBtn} !text-red-600 dark:!text-red-400`}>{getText('Cancelar solicitud', 'Cancel request')}</button>
              )}
            </div>
          </div>
        )}
      </li>
    );
  }

  const views: { key: View; label: string }[] = [
    { key: 'pending', label: getText('Sin ruta', 'No route') },
    { key: 'routed', label: getText('En ruta o recogidas', 'On a route or picked up') },
    { key: 'cancelled', label: getText('Canceladas', 'Cancelled') },
    { key: 'all', label: getText('Todas', 'All') },
  ];
  const filtered = view !== 'pending' || zoneId !== '' || date !== '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-secondary">
          <strong className="text-text-primary">{byLink}</strong> {getText('por enlace', 'by link')} · <strong className="text-text-primary">{byHand}</strong> {getText('cargadas a mano', 'added by hand')}
        </p>
        {editing === null && (
          <button type="button" onClick={() => setEditing('new')} className={primaryBtn}>{getText('Cargar a nombre de un cliente', 'Add on behalf of a customer')}</button>
        )}
      </div>

      {editing !== null && (
        <RequestForm
          key={editing === 'new' ? 'new' : editing.id}
          slug={slug}
          currency={currency}
          zones={zones}
          rates={rates}
          idRequired={idRequired}
          request={editing === 'new' ? null : editing}
          notify={notify}
          onSaved={load}
          onClose={() => setEditing(null)}
        />
      )}

      <div className="flex flex-wrap gap-2">
        <select aria-label={getText('Estado', 'Status')} className={`${input} !w-auto flex-1 sm:flex-none`} value={view} onChange={(e) => setView(e.target.value as View)}>
          {views.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
        </select>
        <select aria-label={getText('Zona', 'Zone')} className={`${input} !w-auto flex-1 sm:flex-none`} value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
          <option value="">{getText('Todas las zonas', 'All zones')}</option>
          {zones.filter((z) => z.purpose === 'pickup').map((z) => <option key={z.id} value={z.id}>{language === 'en' ? z.nameEn || z.name : z.name}</option>)}
        </select>
        <input aria-label={getText('Fecha', 'Date')} type="date" className={`${input} !w-auto flex-1 sm:flex-none`} value={date} onChange={(e) => setDate(e.target.value)} />
        {filtered && <button type="button" onClick={() => { setView('pending'); setZoneId(''); setDate(''); }} className={`${smallBtn} !min-h-11`}>{getText('Limpiar', 'Clear')}</button>}
      </div>

      {loading && <p role="status" className="text-xs text-text-muted">{getText('Actualizando…', 'Refreshing…')}</p>}
      {failed ? (
        <div className={`${panel} text-center`}>
          <p className="text-sm text-text-secondary">{getText('No se pudieron cargar las solicitudes.', "Couldn't load the requests.")}</p>
          <button type="button" onClick={load} className={`${smallBtn} mt-3`}>{getText('Volver a intentar', 'Try again')}</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm text-text-secondary">
            {filtered
              ? getText('Nada con ese filtro.', 'Nothing matches that filter.')
              : getText('No hay solicitudes esperando ruta. Abre las solicitudes por enlace en una ruta o carga una a nombre de un cliente.', 'No requests waiting for a route. Open requests by link on a route, or add one on behalf of a customer.')}
          </p>
        </div>
      ) : (
        groups.map((g) => {
          const free = g.items.filter(canAssign).map((r) => r.id);
          const allMarked = free.length > 0 && free.every((id) => selected.includes(id));
          return (
            <section key={g.name}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{getText('Zona', 'Zone')} {g.name} ({g.items.length})</h3>
                {free.length > 1 && (
                  <button type="button" onClick={() => setSelected((prev) => (allMarked ? prev.filter((id) => !free.includes(id)) : [...prev, ...free.filter((id) => !prev.includes(id))]))} className="min-h-9 text-xs font-semibold text-brand-primary underline">
                    {allMarked ? getText('Desmarcar todas', 'Clear all') : getText('Marcar todas', 'Select all')}
                  </button>
                )}
              </div>
              <ul className="space-y-2">{g.items.map(renderRequest)}</ul>
            </section>
          );
        })
      )}

      {selected.length > 0 && (
        <div className="sticky bottom-20 z-10 space-y-3 rounded-2xl border border-brand-primary bg-surface p-4 shadow-lg">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[12rem] flex-1">
              <span className={label}>{getText('Ruta para estas solicitudes', 'Route for these requests')}</span>
              <select className={input} value={targetId} onChange={(e) => setTarget(e.target.value)}>
                <option value="">{getText('Elige una ruta', 'Choose a route')}</option>
                {openRoutes.map((r) => <option key={r.id} value={r.id}>{r.name} · {formatDate(r.routeDate)}</option>)}
                <option value={NEW_ROUTE}>{getText('+ Ruta nueva', '+ New route')}</option>
              </select>
            </label>
            <button type="button" onClick={createStops} disabled={busy} className={`${primaryBtn} w-full sm:w-auto`}>
              {busy ? getText('Creando…', 'Creating…') : `${getText('Crear paradas', 'Create stops')} (${selected.length})`}
            </button>
          </div>
          {targetId === NEW_ROUTE && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={label}>{getText('Nombre de la ruta', 'Route name')}</span><input className={input} value={newRoute.name} placeholder="Elmira" onChange={(e) => setNewRoute({ ...newRoute, name: e.target.value })} /></label>
              <label><span className={label}>{getText('Fecha', 'Date')}</span><input className={input} type="date" min={today()} value={newRoute.date} onChange={(e) => setNewRoute({ ...newRoute, date: e.target.value })} /></label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
