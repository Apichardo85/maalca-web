'use client';

// Ruta amarrada (R1 y R3 de Rutas y flota): quién va en la ruta (chofer, técnico, ayudante), las paradas de pedido o de
// orden de servicio que se agregan una por una, y el chequeo de lo que piden los clientes contra lo que cubre la
// tripulación. Avisa y sugiere; nunca bloquea la ruta.
import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError, formatDate } from '@/lib/receivables';
import type { AdminRoute, CrewMember, DriverOption } from '@/lib/delivery';
import type { RouteCrewCheck, Unrouted } from '@/lib/fleet';

interface Props {
  slug: string;
  route: AdminRoute;
  drivers: DriverOption[];
  notify: { success: (m: string) => void; error: (m: string) => void };
  onChange: () => Promise<void>;
}

type Role = CrewMember['role'];
const live = (status: string) => status === 'planned' || status === 'loading' || status === 'in_progress';

export function RouteLinksPanel({ slug, route, drivers, notify, onChange }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/api/space/${slug}/fleet/routes/${route.id}`;
  const editable = live(route.status);

  const [crew, setCrew] = useState<{ teamMemberId: string; role: Role }[]>(
    (route.crew ?? []).map((c) => ({ teamMemberId: c.teamMemberId, role: c.role })),
  );
  const [check, setCheck] = useState<RouteCrewCheck | null>(null);
  const [unrouted, setUnrouted] = useState<Unrouted | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCrew((route.crew ?? []).map((c) => ({ teamMemberId: c.teamMemberId, role: c.role })));
  }, [route.crew]);

  // Ruta sin paradas (recién creada solo para pedidos o servicios): la lista de lo que falta por rutear se abre sola.
  const emptyOnOpen = editable && route.stops.length === 0;
  useEffect(() => {
    if (emptyOnOpen) void openAdd();
    // Solo al abrir el detalle de esta ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.id]);

  async function loadCheck() {
    try {
      const res = await fetch(`${base}/crew-check`, { cache: 'no-store' });
      setCheck(res.ok ? await res.json() : null);
    } catch {
      setCheck(null);
    }
  }

  useEffect(() => {
    if (editable) void loadCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.id, route.stopsTotal, (route.crew ?? []).length]);

  const roleLabel: Record<Role, string> = { driver: t('Chofer', 'Driver'), technician: t('Técnico', 'Technician'), helper: t('Ayudante', 'Helper') };
  const nameOf = (id: string) => drivers.find((d) => d.id === id)?.name ?? (route.crew ?? []).find((c) => c.teamMemberId === id)?.name ?? '—';
  const input = 'rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
  const outlineBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold';

  async function send(url: string, method: string, body?: unknown, ok?: string) {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar.', "Couldn't save.")));
        return false;
      }
      if (ok) notify.success(ok);
      await onChange();
      await loadCheck();
      return true;
    } catch {
      notify.error(t('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveCrew(next: { teamMemberId: string; role: Role }[]) {
    if (await send(`${base}/crew`, 'PUT', { members: next }, t('Tripulación guardada.', 'Crew saved.'))) setCrew(next);
  }

  async function openAdd() {
    setAdding(true);
    try {
      const res = await fetch(`/api/space/${slug}/fleet/routes/unrouted`, { cache: 'no-store' });
      setUnrouted(res.ok ? await res.json() : { orders: [], workOrders: [] });
    } catch {
      setUnrouted({ orders: [], workOrders: [] });
    }
  }

  async function addStop(body: { orderId?: string; workOrderId?: string }) {
    if (await send(`${base}/stops`, 'POST', body, t('Parada agregada.', 'Stop added.'))) {
      setUnrouted((u) => u && { orders: u.orders.filter((o) => o.id !== body.orderId), workOrders: u.workOrders.filter((w) => w.id !== body.workOrderId) });
    }
  }

  const linked = [...route.stops].filter((s) => s.orderId || s.workOrderId).sort((a, b) => a.sortOrder - b.sortOrder);
  const available = drivers.filter((d) => !crew.some((c) => c.teamMemberId === d.id));

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
      {/* Tripulación */}
      <div>
        <h3 className="text-sm font-semibold">{t('Quién va en la ruta', 'Who goes on the route')}</h3>
        {crew.length === 0 && !route.driverId ? (
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">{t('Sin tripulación todavía.', 'No crew yet.')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {(crew.length > 0 ? crew : route.driverId ? [{ teamMemberId: route.driverId, role: 'driver' as Role }] : []).map((c) => (
              <li key={c.teamMemberId} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 break-words">{nameOf(c.teamMemberId)}</span>
                {editable ? (
                  <>
                    <select
                      aria-label={t('Papel', 'Role')}
                      value={c.role}
                      disabled={busy}
                      onChange={(e) => {
                        const role = e.target.value as Role;
                        // Un solo chofer: el anterior pasa a ayudante.
                        const next = crew.map((x) => (x.teamMemberId === c.teamMemberId ? { ...x, role } : role === 'driver' && x.role === 'driver' ? { ...x, role: 'helper' as Role } : x));
                        void saveCrew(next.length > 0 ? next : [{ teamMemberId: c.teamMemberId, role }]);
                      }}
                      className={`${input} !py-1.5 text-xs`}
                    >
                      {(['driver', 'technician', 'helper'] as Role[]).map((r) => (
                        <option key={r} value={r}>{roleLabel[r]}</option>
                      ))}
                    </select>
                    {crew.length > 0 && (
                      <button type="button" disabled={busy} onClick={() => saveCrew(crew.filter((x) => x.teamMemberId !== c.teamMemberId))} className={outlineBtn}>
                        {t('Quitar', 'Remove')}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-gray-500 dark:text-neutral-400">{roleLabel[c.role]}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {editable && available.length > 0 && (
          <select
            aria-label={t('Agregar a la ruta', 'Add to the route')}
            value=""
            disabled={busy}
            onChange={(e) => {
              if (!e.target.value) return;
              const current = crew.length > 0 ? crew : route.driverId ? [{ teamMemberId: route.driverId, role: 'driver' as Role }] : [];
              void saveCrew([...current, { teamMemberId: e.target.value, role: current.some((x) => x.role === 'driver') ? 'helper' : 'driver' }]);
            }}
            className={`${input} mt-2 w-full`}
          >
            <option value="">{t('+ Agregar técnico o ayudante…', '+ Add technician or helper…')}</option>
            {available.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Lo que piden los clientes */}
      {editable && check && check.stops.length > 0 && (
        <div className={`rounded-xl p-3 text-sm ${check.covered ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-amber-50 dark:bg-amber-950/30'}`} role="status">
          {check.covered ? (
            <p className="font-medium text-emerald-800 dark:text-emerald-300">{t('La tripulación cubre lo que piden los clientes de esta ruta.', 'The crew covers what this route’s customers ask for.')}</p>
          ) : (
            <>
              <p className="font-medium text-amber-900 dark:text-amber-200">{t('Falta alguien que cubra lo que piden estos clientes:', 'Someone is missing for what these customers ask for:')}</p>
              <ul className="mt-1 space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
                {check.stops.filter((s) => s.missing.length > 0).map((s) => (
                  <li key={s.stopId}>
                    {s.customerName}{s.siteName ? ` · ${s.siteName}` : ''}: {s.missing.map((m) => (language === 'en' && m.nameEn) || m.name).join(', ')}
                  </li>
                ))}
              </ul>
              {check.suggestions.filter((x) => !x.onRoute).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {check.suggestions.filter((x) => !x.onRoute).slice(0, 3).map((x) => (
                    <button
                      key={x.teamMemberId}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const current = crew.length > 0 ? crew : route.driverId ? [{ teamMemberId: route.driverId, role: 'driver' as Role }] : [];
                        void saveCrew([...current, { teamMemberId: x.teamMemberId, role: 'technician' }]);
                      }}
                      className={outlineBtn}
                    >
                      {t('Agregar a', 'Add')} {x.name} ({x.covers.map((c) => (language === 'en' && c.nameEn) || c.name).join(', ')})
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Pedidos y órdenes de servicio en la ruta */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{t('Pedidos y servicios en esta ruta', 'Orders and service visits on this route')}</h3>
          {editable && !adding && (
            <button type="button" onClick={openAdd} className={outlineBtn}>
              {t('Agregar pedido o servicio', 'Add order or service')}
            </button>
          )}
        </div>
        {linked.length === 0 ? (
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">{t('Ninguno todavía.', 'None yet.')}</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {linked.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 break-words">
                  {s.orderCode ? `${t('Pedido', 'Order')} #${s.orderCode}` : `${t('Servicio', 'Service')}${s.workOrderTitle ? `: ${s.workOrderTitle}` : ''}`} · {s.customerName}
                </span>
                {editable && s.status === 'pending' && (
                  <button type="button" disabled={busy} onClick={() => send(`${base}/stops/${s.id}`, 'DELETE', undefined, t('Parada quitada.', 'Stop removed.'))} className={outlineBtn}>
                    {t('Quitar', 'Remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {adding && (
          <div className="mt-3 space-y-3 rounded-xl bg-gray-50 p-3 dark:bg-neutral-900">
            {unrouted === null ? (
              <p className="text-xs text-gray-500">{t('Cargando…', 'Loading…')}</p>
            ) : unrouted.orders.length === 0 && unrouted.workOrders.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-neutral-400">
                {t('No hay pedidos aceptados ni órdenes de servicio abiertas por rutear.', 'No accepted orders or open service orders to route.')}
              </p>
            ) : (
              <>
                {unrouted.orders.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">{t('Pedidos', 'Orders')}</p>
                    <ul className="mt-1 space-y-1">
                      {unrouted.orders.map((o) => (
                        <li key={o.id} className="flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 break-words">
                            #{o.code} · {o.customerName} · {o.currency} {o.total.toFixed(2)}{o.scheduledFor ? ` · ${formatDate(o.scheduledFor)}` : ''}
                          </span>
                          <button type="button" disabled={busy} onClick={() => addStop({ orderId: o.id })} className={outlineBtn}>{t('Agregar', 'Add')}</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {unrouted.workOrders.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">{t('Órdenes de servicio', 'Service orders')}</p>
                    <ul className="mt-1 space-y-1">
                      {unrouted.workOrders.map((w) => (
                        <li key={w.id} className="flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 break-words">
                            {w.title ?? w.type} · {w.customerName}{w.siteName ? ` · ${w.siteName}` : ''}{w.scheduledFor ? ` · ${formatDate(w.scheduledFor)}` : ''}
                          </span>
                          <button type="button" disabled={busy} onClick={() => addStop({ workOrderId: w.id })} className={outlineBtn}>{t('Agregar', 'Add')}</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
            <button type="button" onClick={() => setAdding(false)} className={outlineBtn}>{t('Cerrar', 'Close')}</button>
          </div>
        )}
      </div>

      {(route.odometerStart != null || route.odometerEnd != null) && (
        <p className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Odómetro', 'Odometer')}: {route.odometerStart ?? '—'} → {route.odometerEnd ?? '—'} {route.odometerUnit ?? 'km'}
          {route.odometerStart != null && route.odometerEnd != null && ` (${(route.odometerEnd - route.odometerStart).toFixed(1)} ${route.odometerUnit ?? 'km'})`}
        </p>
      )}
    </div>
  );
}
