'use client';

// Rutas (admin): lista agrupada por día, detalle desplegable de cada ruta (paradas con dirección y estado, cuadre de lo
// cargado/entregado/cobrado) y edición mientras la ruta no haya salido. La edición de paradas la limita el API
// ("planned"/"loading"); una ruta en curso o cerrada se puede mirar completa, no modificar.
import { useMemo, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { formatDate, readApiError } from '@/lib/receivables';
import { isPlainStop, type AdminRoute, type DriverOption, type Reconciliation, type RouteStop, type Vehicle } from '@/lib/delivery';
import { RouteLinksPanel } from './RouteLinksPanel';
import { StopProofView } from '@/components/fleet/StopProofView';
import type { ServiceZone } from '@/lib/embarques';
import { AnnouncementPanel } from '../embarques/AnnouncementPanel';
import { PickupPayments } from '../embarques/PickupPayments';
import { buttonClasses } from '@/components/ds/Button';
import { MapPin, Phone, Truck, User, X, ChevronUp, ChevronDown } from 'lucide-react';

interface Customer {
  id: string;
  name: string;
  phone: string | null;
  address?: string | null;
}

interface Props {
  slug: string;
  currency?: 'USD' | 'DOP';
  routes: AdminRoute[];
  vehicles: Vehicle[];
  drivers: DriverOption[];
  customers: Customer[];
  onChange: () => Promise<void>;
  notify: { success: (m: string) => void; error: (m: string) => void };
  /** Módulo Embarques: la ruta puede no tener clientes (sus paradas salen de solicitudes) y se comparte por enlace. */
  cargo?: { pickupZones: ServiceZone[]; businessName: string; logoUrl: string | null };
}

interface Form {
  id: string | null;
  name: string;
  date: string;
  vehicleId: string;
  driverId: string;
  stops: string[]; // customerIds en orden de visita
  pickups: number; // recogidas de embarques que ya tiene: el API las conserva al guardar
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const today = () => new Date().toLocaleDateString('en-CA');
const canEdit = (status: string) => status === 'planned' || status === 'loading';

const STATUS_CHIP: Record<string, string> = {
  planned: 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
  loading: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  in_progress: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  completed: 'bg-gray-100 text-gray-700 dark:bg-neutral-800 dark:text-neutral-300',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300',
};

const STOP_CHIP: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-700 dark:bg-neutral-800 dark:text-neutral-300',
  visited: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  skipped: 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400',
  failed: 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300',
};

export function RoutesTab({ slug, currency = 'DOP', routes, vehicles, drivers, customers, onChange, notify, cargo }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const [form, setForm] = useState<Form | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  // Chofer/camión asignados desde la tarjeta (sin abrir el formulario) y repetición de una ruta en otra fecha.
  const [assigning, setAssigning] = useState<string | null>(null);
  const [repeat, setRepeat] = useState<{ id: string; date: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [recon, setRecon] = useState<Record<string, Reconciliation | 'loading' | 'error'>>({});
  // El listado del API no trae las paradas: se piden al abrir una ruta (o al editarla).
  const [details, setDetails] = useState<Record<string, AdminRoute | 'loading' | 'error'>>({});

  const byId = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
  const outlineBtn = buttonClasses('secondary', 'sm');
  const statusLabel: Record<string, string> = {
    planned: getText('Planificada', 'Planned'),
    loading: getText('Cargando', 'Loading'),
    in_progress: getText('En ruta', 'In progress'),
    completed: getText('Completada', 'Completed'),
    cancelled: getText('Cancelada', 'Cancelled'),
  };
  const stopLabel: Record<string, string> = {
    pending: getText('Pendiente', 'Pending'),
    visited: getText('Visitada', 'Visited'),
    skipped: getText('Omitida', 'Skipped'),
    failed: getText('No se pudo', 'Failed'),
  };
  const money = (n: number) => `${currency === 'USD' ? 'US$' : 'RD$'} ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const time = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleTimeString(language === 'en' ? 'en-US' : 'es', { hour: 'numeric', minute: '2-digit' }) : null;

  const matches = useMemo(() => {
    const q = norm(query.trim());
    if (!form || q.length < 2) return [];
    return customers
      .filter((c) => !form.stops.includes(c.id) && (norm(c.name).includes(q) || (c.phone ?? '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '§')))
      .slice(0, 8);
  }, [customers, form, query]);

  // Rutas agrupadas por día: hoy, próximas (la más cercana primero) y anteriores (la más reciente primero).
  const groups = useMemo(() => {
    const t = today();
    const day = (r: AdminRoute) => r.routeDate.slice(0, 10);
    const sortAsc = (a: AdminRoute, b: AdminRoute) => day(a).localeCompare(day(b)) || a.name.localeCompare(b.name);
    return [
      { key: 'today', title: getText('Hoy', 'Today'), items: routes.filter((r) => day(r) === t).sort(sortAsc) },
      { key: 'next', title: getText('Próximas', 'Upcoming'), items: routes.filter((r) => day(r) > t).sort(sortAsc) },
      { key: 'past', title: getText('Anteriores', 'Past'), items: routes.filter((r) => day(r) < t).sort((a, b) => sortAsc(b, a)) },
    ].filter((g) => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, language]);

  function move(i: number, dir: -1 | 1) {
    if (!form) return;
    const j = i + dir;
    if (j < 0 || j >= form.stops.length) return;
    const stops = [...form.stops];
    [stops[i], stops[j]] = [stops[j], stops[i]];
    setForm({ ...form, stops });
  }

  function pickVehicle(vehicleId: string) {
    if (!form) return;
    const v = vehicles.find((x) => x.id === vehicleId);
    setForm({ ...form, vehicleId, driverId: v?.driverId && !form.driverId ? v.driverId : form.driverId });
  }

  async function save() {
    if (!form) return;
    if (!form.name.trim()) {
      notify.error(getText('Ponle un nombre a la ruta.', 'Give the route a name.'));
      return;
    }
    // Una ruta puede nacer sin clientes: sus paradas pueden ser solo pedidos u órdenes de servicio, que se agregan
    // en su detalle (se abre solo al guardarla).
    setSaving(true);
    try {
      const res = await fetch(form.id ? `/api/space/${slug}/routes/${form.id}` : `/api/space/${slug}/routes`, {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          routeDate: form.date,
          vehicleId: form.vehicleId || null,
          driverId: form.driverId || null,
          customerIds: form.stops,
        }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo guardar la ruta.', "Couldn't save the route.")));
        return;
      }
      notify.success(getText('Ruta guardada.', 'Route saved.'));
      const created = !form.id ? ((await res.json().catch(() => null)) as AdminRoute | null) : null;
      setForm(null);
      setQuery('');
      await onChange();
      // Ruta nueva: se abre su detalle para agregar pedidos, servicios y tripulación sin buscarla.
      if (created?.id) {
        setOpenId(created.id);
        void loadDetail(created.id, true);
      }
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function cancel(r: AdminRoute) {
    if (!window.confirm(getText(`¿Cancelar la ruta "${r.name}"?`, `Cancel route "${r.name}"?`))) return;
    try {
      const res = await fetch(`/api/space/${slug}/routes/${r.id}/cancel`, { method: 'POST' });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo cancelar la ruta.', "Couldn't cancel the route.")));
        return;
      }
      notify.success(getText('Ruta cancelada.', 'Route cancelled.'));
      await onChange();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    }
  }

  async function loadDetail(id: string, force = false): Promise<AdminRoute | null> {
    const cached = details[id];
    if (!force && cached && typeof cached !== 'string') return cached;
    setDetails((prev) => ({ ...prev, [id]: 'loading' }));
    try {
      const res = await fetch(`/api/space/${slug}/routes/${id}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('detail');
      const data: AdminRoute = await res.json();
      setDetails((prev) => ({ ...prev, [id]: data }));
      return data;
    } catch {
      setDetails((prev) => ({ ...prev, [id]: 'error' }));
      return null;
    }
  }

  async function toggle(r: AdminRoute) {
    if (openId === r.id) {
      setOpenId(null);
      return;
    }
    setOpenId(r.id);
    void loadDetail(r.id);
    if ((r.status === 'in_progress' || r.status === 'completed') && !recon[r.id]) {
      setRecon((prev) => ({ ...prev, [r.id]: 'loading' }));
      try {
        const res = await fetch(`/api/space/${slug}/routes/${r.id}/reconciliation`, { cache: 'no-store' });
        if (!res.ok) throw new Error('recon');
        const data: Reconciliation = await res.json();
        setRecon((prev) => ({ ...prev, [r.id]: data }));
      } catch {
        setRecon((prev) => ({ ...prev, [r.id]: 'error' }));
      }
    }
  }

  async function startEdit(r: AdminRoute) {
    const full = await loadDetail(r.id);
    if (!full) {
      notify.error(getText('No se pudieron cargar las paradas de la ruta.', "Couldn't load the route's stops."));
      return;
    }
    setForm({
      id: r.id,
      name: r.name,
      date: r.routeDate.slice(0, 10),
      vehicleId: r.vehicleId ?? '',
      driverId: r.driverId ?? '',
      stops: sortedCustomerIds(full),
      pickups: full.stops.filter((s) => !isPlainStop(s)).length,
    });
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Recogidas, pedidos y servicios los conserva el API solo: aquí van solo las paradas de cliente suelto.
  const sortedCustomerIds = (full: AdminRoute) =>
    [...full.stops].sort((a, b) => a.sortOrder - b.sortOrder).flatMap((s) => (s.customerId && isPlainStop(s) ? [s.customerId] : []));

  // Cambia chofer y/o camión de una ruta que todavía no salió, directo desde la tarjeta. Las paradas se conservan.
  async function quickAssign(r: AdminRoute, patch: { driverId?: string | null; vehicleId?: string | null }) {
    setAssigning(r.id);
    try {
      const full = await loadDetail(r.id);
      if (!full) {
        notify.error(getText('No se pudieron cargar las paradas de la ruta.', "Couldn't load the route's stops."));
        return;
      }
      const vehicleId = 'vehicleId' in patch ? patch.vehicleId ?? null : r.vehicleId ?? null;
      let driverId = 'driverId' in patch ? patch.driverId ?? null : r.driverId ?? null;
      // Al poner camión a una ruta sin chofer, se usa el conductor habitual de ese camión.
      if ('vehicleId' in patch && !driverId) driverId = vehicles.find((v) => v.id === vehicleId)?.driverId ?? null;
      const res = await fetch(`/api/space/${slug}/routes/${r.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: r.name, routeDate: r.routeDate.slice(0, 10), vehicleId, driverId, customerIds: sortedCustomerIds(full) }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo asignar.', "Couldn't assign.")));
        return;
      }
      notify.success(getText('Asignado.', 'Assigned.'));
      setDetails((prev) => { const next = { ...prev }; delete next[r.id]; return next; });
      await onChange();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setAssigning(null);
    }
  }

  // Las rutas se repiten casi igual cada día: copia nombre, camión, chofer y paradas a otra fecha.
  async function repeatRoute(r: AdminRoute, date: string) {
    if (!date) return;
    setAssigning(r.id);
    try {
      const full = await loadDetail(r.id);
      if (!full) {
        notify.error(getText('No se pudieron cargar las paradas de la ruta.', "Couldn't load the route's stops."));
        return;
      }
      const [, mm, dd] = date.split('-');
      const base = r.name.replace(/\s*(—|-)?\s*\d{1,2}\/\d{1,2}$/, '').trim() || r.name;
      const res = await fetch(`/api/space/${slug}/routes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${base} — ${dd}/${mm}`, routeDate: date, vehicleId: r.vehicleId ?? null, driverId: r.driverId ?? null, customerIds: sortedCustomerIds(full) }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, getText('No se pudo repetir la ruta.', "Couldn't repeat the route.")));
        return;
      }
      notify.success(getText('Ruta creada para esa fecha.', 'Route created for that date.'));
      setRepeat(null);
      await onChange();
    } catch {
      notify.error(getText('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setAssigning(null);
    }
  }

  function addressOf(s: RouteStop): string | null {
    return s.customerAddress || (s.customerId && byId.get(s.customerId)?.address) || null;
  }

  function mapsUrl(s: RouteStop): string | null {
    if (s.customerLat != null && s.customerLng != null) return `https://www.google.com/maps/dir/?api=1&destination=${s.customerLat},${s.customerLng}`;
    const a = addressOf(s);
    return a ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}` : null;
  }

  const hasPickups = (rc: Reconciliation) => !!cargo || (rc.packagesDeclared ?? 0) > 0 || (rc.pickupPayments?.length ?? 0) > 0;

  // Cierre de una ruta con recogidas: declarado contra recogido y lo cobrado por forma de pago. Si además repartió
  // envases, sus cifras van después.
  const usedContainers = (rc: Reconciliation) => rc.loadedFull !== null || rc.deliveredFull > 0 || rc.returnedEmpty > 0 || rc.damaged > 0;

  function cargoFigures(rc: Reconciliation): [string, string | number][] {
    const delivered = usedContainers(rc);
    return [
      [getText('Bultos declarados', 'Packages declared'), rc.packagesDeclared ?? 0],
      [getText('Bultos recogidos', 'Packages picked up'), rc.packagesCollected ?? 0],
      [getText('Cobrado en efectivo', 'Cash collected'), money(rc.collectedCash)],
      [getText('Cobrado por transferencia', 'Transfers collected'), money(rc.collectedTransfer)],
      [getText('Zelle confirmado', 'Zelle confirmed'), money(rc.collectedZelle ?? 0)],
      [getText('Cash App confirmado', 'Cash App confirmed'), money(rc.collectedCashApp ?? 0)],
      [getText('Se cobra en RD', 'To collect in DR'), money(rc.collectedAtDestination ?? 0)],
      [getText('Por confirmar', 'To confirm'), money(rc.amountToConfirm ?? 0)],
      ...(delivered
        ? ([
            [getText('Cargados', 'Loaded'), rc.loadedFull ?? '—'],
            [getText('Entregados', 'Delivered'), rc.deliveredFull],
            [getText('Vacíos recogidos', 'Empties back'), rc.returnedEmpty],
            [getText('Dañados', 'Damaged'), rc.damaged],
          ] as [string, string | number][])
        : []),
    ];
  }

  function renderRoute(r: AdminRoute) {
    const open = openId === r.id;
    const det = details[r.id];
    const full = det && typeof det !== 'string' ? det : null;
    const stops = [...(full?.stops ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    const pct = r.stopsTotal > 0 ? Math.round((r.stopsDone / r.stopsTotal) * 100) : 0;
    const noAddr = stops.filter((st) => !addressOf(st)).length;
    const rc = recon[r.id];
    return (
      <li key={r.id} className="overflow-hidden rounded-2xl border border-gray-200 dark:border-neutral-800">
        <button type="button" onClick={() => toggle(r)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left hover:bg-gray-50 dark:hover:bg-neutral-900/60">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="break-words text-sm font-semibold text-gray-900 dark:text-white">{r.name}</p>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CHIP[r.status] ?? STATUS_CHIP.completed}`}>{statusLabel[r.status] ?? r.status}</span>
              {noAddr > 0 && canEdit(r.status) && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  {noAddr} {getText('sin dirección', 'no address')}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
              {formatDate(r.routeDate)} · <span className="inline-flex items-center gap-1.5"><Truck className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{r.vehiclePlate ?? getText('Sin vehículo', 'No vehicle')}</span> · <span className="inline-flex items-center gap-1.5"><User className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{r.driverName ?? getText('Sin conductor', 'No driver')}</span>
            </p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
              </div>
              <span className="shrink-0 text-xs text-gray-500 dark:text-neutral-400">
                {r.stopsDone}/{r.stopsTotal} {getText('paradas', 'stops')}
              </span>
            </div>
          </div>
          <ChevronDown aria-hidden="true" strokeWidth={1.75} className={`mt-1 h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {/* Mientras la ruta no haya salido, chofer y camión se cambian aquí mismo, sin abrir el formulario. */}
        {canEdit(r.status) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-3 dark:border-neutral-800">
            <select
              aria-label={getText('Chofer', 'Driver')}
              value={r.driverId ?? ''}
              disabled={assigning === r.id}
              onChange={(e) => quickAssign(r, { driverId: e.target.value || null })}
              className={`${input} !w-auto min-w-[10rem] flex-1 !py-2.5 ${r.driverId ? '' : 'border-amber-400 dark:border-amber-500'}`}
            >
              <option value="">{getText('Asignar chofer…', 'Assign driver…')}</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              aria-label={getText('Camión', 'Truck')}
              value={r.vehicleId ?? ''}
              disabled={assigning === r.id}
              onChange={(e) => quickAssign(r, { vehicleId: e.target.value || null })}
              className={`${input} !w-auto min-w-[10rem] flex-1 !py-2.5`}
            >
              <option value="">{getText('Sin camión', 'No truck')}</option>
              {vehicles.filter((v) => v.isActive).map((v) => (
                <option key={v.id} value={v.id}>{v.name ? `${v.name} · ${v.plate}` : v.plate}</option>
              ))}
            </select>
          </div>
        )}

        {open && (
          <div className="space-y-4 border-t border-gray-200 p-4 dark:border-neutral-800">
            <div className="flex flex-wrap gap-2">
              <a href={`/space/${slug}/ruta/${r.id}`} className={outlineBtn}>
                {cargo ? getText('Abrir hoja del chofer', 'Open driver sheet') : getText('Abrir hoja de reparto', 'Open delivery sheet')}
              </a>
              {r.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => setRepeat(repeat?.id === r.id ? null : { id: r.id, date: new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA') })}
                  className={outlineBtn}
                >
                  {getText('Repetir en otra fecha', 'Repeat on another date')}
                </button>
              )}
              {canEdit(r.status) && (
                <>
                  <button type="button" onClick={() => startEdit(r)} className={buttonClasses('primary', 'sm')}>
                    {getText('Editar ruta', 'Edit route')}
                  </button>
                  <button type="button" onClick={() => cancel(r)} className={outlineBtn}>
                    {getText('Cancelar ruta', 'Cancel route')}
                  </button>
                </>
              )}
            </div>
            {repeat?.id === r.id && (
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" value={repeat.date} onChange={(e) => setRepeat({ id: r.id, date: e.target.value })} className={`${input} !w-auto`} />
                <button type="button" disabled={assigning === r.id || !repeat.date} onClick={() => repeatRoute(r, repeat.date)} className={buttonClasses('primary', 'sm')}>
                  {getText('Crear ruta', 'Create route')}
                </button>
              </div>
            )}
            {!canEdit(r.status) && r.status !== 'cancelled' && (
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {getText('La ruta ya salió o está cerrada: se puede ver completa, pero no modificar.', 'The route has left or is closed: you can view it in full but not change it.')}
              </p>
            )}

            {!cargo && (
              <RouteLinksPanel
                slug={slug}
                route={full ?? r}
                drivers={drivers}
                notify={notify}
                onChange={async () => {
                  await loadDetail(r.id, true);
                  await onChange();
                }}
              />
            )}

            {/* Al salir la ruta el enlace deja de recibir: ya no hay nada que compartir. */}
            {cargo && canEdit(r.status) && (
              <AnnouncementPanel slug={slug} route={r} zones={cargo.pickupZones} businessName={cargo.businessName} logoUrl={cargo.logoUrl} notify={notify} />
            )}

            {/* Cuadre: solo cuando la ruta ya salió */}
            {(r.status === 'in_progress' || r.status === 'completed') && (
              <div>
                <h3 className="text-sm font-semibold">{getText('Cuadre', 'Reconciliation')}</h3>
                {rc === 'loading' || rc === undefined ? (
                  <p className="mt-1 text-xs text-gray-500">{getText('Cargando…', 'Loading…')}</p>
                ) : rc === 'error' ? (
                  <p className="mt-1 text-xs text-red-600">{getText('No se pudo cargar el cuadre.', "Couldn't load the reconciliation.")}</p>
                ) : (
                  <>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                    {(hasPickups(rc) ? cargoFigures(rc) : [
                      // Envases (agua y hielo): solo si la ruta cargó o movió envases; una tienda no ve "vacíos" ni "llenos".
                      ...(usedContainers(rc) ? ([
                        [getText('Cargados', 'Loaded'), rc.loadedFull ?? '—'],
                        [getText('Entregados', 'Delivered'), rc.deliveredFull],
                        [getText('Vacíos recogidos', 'Empties back'), rc.returnedEmpty],
                        [getText('Por volver llenos', 'Full to return'), rc.fullRemaining ?? '—'],
                      ] as [string, string | number][]) : []),
                      [getText('Vendido', 'Sales'), money(rc.salesTotal)],
                      [getText('Cobrado en efectivo', 'Cash collected'), money(rc.collectedCash)],
                      [getText('Cobrado por transferencia', 'Transfers collected'), money(rc.collectedTransfer)],
                      ...(usedContainers(rc) ? ([[getText('Dañados', 'Damaged'), rc.damaged]] as [string, string | number][]) : []),
                    ] as [string, string | number][]).map(([label, value]) => (
                      <div key={String(label)} className="rounded-xl bg-gray-50 p-2 dark:bg-neutral-900">
                        <dt className="text-xs text-gray-500 dark:text-neutral-400">{label}</dt>
                        <dd className="mt-0.5 text-sm font-bold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <PickupPayments
                    slug={slug}
                    routeId={r.id}
                    payments={rc.pickupPayments ?? []}
                    money={money}
                    notify={notify}
                    onChange={(next) => setRecon((prev) => ({ ...prev, [r.id]: next }))}
                  />
                  </>
                )}
              </div>
            )}

            {/* Paradas */}
            <div>
              <h3 className="text-sm font-semibold">
                {getText('Paradas', 'Stops')} ({stops.length})
              </h3>
              {det === undefined || det === 'loading' ? (
                <p className="mt-1 text-xs text-gray-500">{getText('Cargando paradas…', 'Loading stops…')}</p>
              ) : det === 'error' ? (
                <p className="mt-1 text-xs text-red-600">{getText('No se pudieron cargar las paradas.', "Couldn't load the stops.")}</p>
              ) : stops.length === 0 ? (
                <p className="mt-1 text-xs text-gray-500">{getText('Esta ruta no tiene paradas.', 'This route has no stops.')}</p>
              ) : (
                <ol className="mt-2 space-y-2">
                  {stops.map((s, i) => {
                    const addr = addressOf(s);
                    const url = mapsUrl(s);
                    const arrived = time(s.arrivedAt);
                    const visited = time(s.visitedAt);
                    return (
                      <li key={s.id} className="flex gap-3 rounded-xl bg-gray-50 p-3 dark:bg-neutral-900">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-gray-600 shadow-sm dark:bg-neutral-800 dark:text-neutral-300">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="break-words text-sm font-medium">{s.customerName}</p>
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STOP_CHIP[s.status] ?? STOP_CHIP.pending}`}>{stopLabel[s.status] ?? s.status}</span>
                            {s.kind === 'pickup' && <span className="text-xs font-semibold text-gray-500 dark:text-neutral-400">{getText('Recogida', 'Pickup')} #{s.pickupCode}</span>}
                            {s.orderCode && <span className="text-xs font-semibold text-gray-500 dark:text-neutral-400">{getText('Pedido', 'Order')} #{s.orderCode}</span>}
                            {s.kind === 'service' && (
                              <span className="text-xs font-semibold text-gray-500 dark:text-neutral-400">
                                {getText('Servicio', 'Service')}{s.workOrderTitle ? `: ${s.workOrderTitle}` : ''}{s.siteName ? ` · ${s.siteName}` : ''}
                              </span>
                            )}
                          </div>
                          {addr ? (
                            <p className="mt-0.5 break-words text-xs text-gray-500 dark:text-neutral-400">
                              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{addr}</span>
                              {url && (
                                <a href={url} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold underline">
                                  {getText('Ver en el mapa', 'View on map')}
                                </a>
                              )}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{getText('Sin dirección.', 'No address.')}</span>{' '}
                              <a href={`/space/${slug}/clientes`} className="underline">{getText('Agrégala en Clientes', 'Add it in Customers')}</a>
                            </p>
                          )}
                          {(s.customerPhone || arrived || visited) && (
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                              {s.customerPhone && <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{s.customerPhone}</span>}
                              {s.customerPhone && (arrived || visited) ? ' · ' : null}
                              {[arrived ? `${getText('Llegó', 'Arrived')} ${arrived}` : null, visited ? `${getText('Atendida', 'Served')} ${visited}` : null].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {s.notes && <p className="mt-0.5 break-words text-xs italic text-gray-500 dark:text-neutral-400">{s.notes}</p>}
                          {s.proof && <StopProofView proof={s.proof} />}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        )}
      </li>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{getText('Rutas', 'Routes')}</h2>
          <p className="text-xs text-gray-500 dark:text-neutral-400">{getText('Toca una ruta para ver sus paradas y su cuadre.', 'Tap a route to see its stops and reconciliation.')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({ id: null, name: '', date: today(), vehicleId: '', driverId: '', stops: [], pickups: 0 });
            setQuery('');
          }}
          className={buttonClasses('primary', 'md', 'shrink-0')}
        >
          + {getText('Nueva ruta', 'New route')}
        </button>
      </div>

      {form && (
        <div className="mt-3 space-y-3 rounded-2xl border border-gray-200 p-4 dark:border-neutral-800">
          <h3 className="text-sm font-semibold">{form.id ? getText('Editar ruta', 'Edit route') : getText('Nueva ruta', 'New route')}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={input} placeholder={getText('Nombre (ej. Ruta Azua centro)', 'Name (e.g. Downtown route)')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={input} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <select className={input} value={form.vehicleId} onChange={(e) => pickVehicle(e.target.value)}>
              <option value="">{getText('Vehículo', 'Vehicle')}</option>
              {vehicles.filter((v) => v.isActive).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate}
                  {v.name ? ` · ${v.name}` : ''}
                </option>
              ))}
            </select>
            <select className={input} value={form.driverId} onChange={(e) => setForm({ ...form, driverId: e.target.value })}>
              <option value="">{getText('Conductor', 'Driver')}</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          {drivers.length === 0 && (
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              {getText('Aún no hay conductores. Agrégalos en ', 'No drivers yet. Add them in ')}
              <a href={`/space/${slug}/equipo`} className="font-semibold underline">{getText('Equipo', 'Team')}</a>
              {getText(' (rol Conductor) y dales acceso al dashboard.', ' (Driver role) and give them dashboard access.')}
            </p>
          )}

          <div>
            <p className="text-sm font-semibold">
              {cargo ? getText('Entregas a clientes', 'Customer deliveries') : getText('Paradas', 'Stops')} ({form.stops.length})
            </p>
            {!cargo && form.stops.length === 0 && form.pickups === 0 && (
              <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                {getText(
                  'Sin clientes sueltos: guárdala y agrega pedidos u órdenes de servicio en su detalle.',
                  'No standalone customers: save it and add orders or service orders in its detail.',
                )}
              </p>
            )}
            {(cargo || form.pickups > 0) && (
              <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                {form.pickups > 0 && `${getText(`${form.pickups} recogidas ya están en la ruta y se conservan.`, `${form.pickups} pickups are already on the route and will be kept.`)} `}
                {getText('Las recogidas se agregan desde Solicitudes. Los clientes son opcionales.', 'Pickups are added from Requests. Customers are optional.')}
              </p>
            )}
            <ol className="mt-2 space-y-1">
              {form.stops.map((id, i) => {
                const c = byId.get(id);
                return (
                  <li key={id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-1.5 text-sm dark:bg-neutral-900">
                    <span className="w-6 shrink-0 text-center text-gray-500 dark:text-neutral-400">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{c?.name ?? id}</span>
                      {c && !c.address && <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">{getText('Sin dirección', 'No address')}</span>}
                    </span>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={getText('Subir', 'Move up')} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40"><ChevronUp className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === form.stops.length - 1} aria-label={getText('Bajar', 'Move down')} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40"><ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                    <button type="button" onClick={() => setForm({ ...form, stops: form.stops.filter((s) => s !== id) })} aria-label={getText('Quitar', 'Remove')} className="flex h-8 w-8 items-center justify-center rounded border border-gray-300 dark:border-neutral-700"><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ol>
            <input className={`${input} mt-2`} placeholder={getText('Buscar cliente para agregar…', 'Search a customer to add…')} value={query} onChange={(e) => setQuery(e.target.value)} />
            {matches.length > 0 && (
              <ul className="mt-1 overflow-hidden rounded-lg border border-gray-200 dark:border-neutral-700">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => { setForm({ ...form, stops: [...form.stops, c.id] }); setQuery(''); }} className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-neutral-800">
                      {c.name}
                      {c.phone ? <span className="ml-2 text-xs text-gray-500 dark:text-neutral-400">{c.phone}</span> : null}
                      {!c.address && <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-400">{getText('sin dirección', 'no address')}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => { setForm(null); setQuery(''); }} disabled={saving} className={buttonClasses('secondary', 'md')}>
              {getText('Cancelar', 'Cancel')}
            </button>
            <button type="button" onClick={save} disabled={saving} className={buttonClasses('primary', 'md')}>
              {saving ? getText('Guardando…', 'Saving…') : getText('Guardar ruta', 'Save route')}
            </button>
          </div>
        </div>
      )}

      {routes.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-gray-300 p-8 text-center dark:border-neutral-700">
          <p className="text-sm text-gray-500 dark:text-neutral-400">{getText('Aún no hay rutas. Crea la primera con "Nueva ruta".', 'No routes yet. Create the first one with "New route".')}</p>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
              {g.title} <span className="font-normal">({g.items.length})</span>
            </h3>
            <ul className="space-y-2">
              {g.items.map((r) => (
                renderRoute(r)
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
