'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { Modal } from '@/components/ui/Modal';
import { WorkOrderSummary } from '@/components/equipment/WorkOrderCard';
import { WorkOrderCompleteForm } from '@/components/equipment/WorkOrderCompleteForm';
import {
  equipApi,
  loadTeam,
  todayIso,
  ui,
  WO_STATUS_LABEL,
  WO_TYPE_LABEL,
  type AssetPage,
  type AssetRow,
  type TeamMemberLite,
  type WorkOrder,
  type WorkOrderStatus,
  type WorkOrderType,
} from '@/lib/equipment';

const COLUMNS: WorkOrderStatus[] = ['unassigned', 'assigned', 'in_progress', 'done'];
const CREATE_TYPES: WorkOrderType[] = ['corrective', 'preventive', 'inspection', 'installation', 'delivery', 'removal'];

interface Props {
  slug: string;
  canManage: boolean;
}

// Tablero de órdenes de servicio por estado: crear, asignar técnico y fecha, terminar (también el dueño) y cancelar.
export function OrdenesContent({ slug, canManage }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [team, setTeam] = useState<TeamMemberLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'' | WorkOrderType>('');
  const [open, setOpen] = useState<WorkOrder | null>(null);
  const [mode, setMode] = useState<'view' | 'complete'>('view');
  const [showNew, setShowNew] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOrders(await equipApi<WorkOrder[]>(slug, `work-orders?take=300${typeFilter ? `&type=${typeFilter}` : ''}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [slug, typeFilter]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void loadTeam(slug).then(setTeam); }, [slug]);

  const byStatus = useMemo(() => {
    const map = new Map<WorkOrderStatus, WorkOrder[]>(COLUMNS.map((c) => [c, []]));
    for (const o of orders) map.get(o.status)?.push(o);
    map.set('done', (map.get('done') ?? []).slice(0, 30));
    return map;
  }, [orders]);

  const patch = async (o: WorkOrder, body: Record<string, unknown>) => {
    setError(null);
    try {
      const updated = await equipApi<WorkOrder>(slug, `work-orders/${o.id}`, 'PATCH', body);
      setOpen(updated);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const cancel = async (o: WorkOrder) => {
    const reason = window.prompt(t('¿Por qué se cancela?', 'Why is it canceled?')) ?? undefined;
    if (reason === undefined) return;
    try {
      await equipApi<WorkOrder>(slug, `work-orders/${o.id}/cancel`, 'POST', { reason });
      setOpen(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{t('Órdenes de servicio', 'Work orders')}</h1>
          <p className={ui.muted}>{t('Instalaciones, preventivos, correctivos, entregas y retiros de tus equipos.', 'Installations, preventive and corrective service, deliveries and removals of your equipment.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className={`${ui.input} w-auto`} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as WorkOrderType | '')}>
            <option value="">{t('Todos los tipos', 'All types')}</option>
            {CREATE_TYPES.map((ty) => <option key={ty} value={ty}>{WO_TYPE_LABEL[ty][language]}</option>)}
          </select>
          {canManage && <button type="button" className={ui.secondary} onClick={() => setShowSettings(true)}>{t('Ajustes', 'Settings')}</button>}
          {canManage && <button type="button" className={ui.primary} onClick={() => setShowNew(true)}>+ {t('Nueva orden', 'New work order')}</button>}
        </div>
      </div>
      <ModuleIntro
        id="ordenes"
        summary={t(
          'Tablero con todas las órdenes de servicio de tus equipos, ordenadas por estado.',
          'Board with all the work orders for your equipment, grouped by status.',
        )}
        steps={[
          t('Toca + Nueva orden, elige el tipo, el equipo, la fecha y el técnico, y toca Crear orden.', 'Tap + New work order, choose the type, equipment, date and technician, then tap Create order.'),
          t('Las órdenes pasan por Sin asignar, Asignada, En curso y Hecha.', 'Orders move through Unassigned, Assigned, In progress and Done.'),
          t('Toca una orden para cambiar el técnico o la fecha, o para Terminar o Cancelar orden.', 'Tap an order to change the technician or date, or to Finish or Cancel order.'),
          t('En Ajustes defines con cuántos días de anticipación se crean solas las preventivas.', 'In Settings you set how many days ahead preventive orders are created automatically.'),
        ]}
      />
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {loading ? <p className={ui.muted}>{t('Cargando…', 'Loading…')}</p> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col} className="space-y-2">
              <h2 className="text-sm font-semibold">{WO_STATUS_LABEL[col][language]} <span className={ui.muted}>({byStatus.get(col)?.length ?? 0})</span></h2>
              {(byStatus.get(col) ?? []).length === 0 && <p className={ui.muted}>{t('Nada aquí.', 'Nothing here.')}</p>}
              {(byStatus.get(col) ?? []).map((o) => (
                <button key={o.id} type="button" className={`${ui.card} block w-full text-left`} onClick={() => { setMode('view'); setOpen(o); }}>
                  <WorkOrderSummary order={o} language={language} />
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''} size="lg">
        {open && (mode === 'complete' ? (
          <WorkOrderCompleteForm slug={slug} order={open} language={language} onCancel={() => setMode('view')}
            onDone={(done) => { setOpen(done); setMode('view'); void load(); }} />
        ) : (
          <div className="space-y-4">
            <WorkOrderSummary order={open} language={language} full />
            {canManage && ['unassigned', 'assigned', 'in_progress'].includes(open.status) && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={ui.label}>{t('Técnico', 'Technician')}</label>
                  <select className={ui.input} value={open.assignedTeamMemberId ?? ''}
                    onChange={(e) => patch(open, e.target.value ? { assignedTeamMemberId: e.target.value } : { clearAssigned: true })}>
                    <option value="">{t('Sin asignar', 'Unassigned')}</option>
                    {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={ui.label}>{t('Fecha', 'Date')}</label>
                  <input type="date" className={ui.input} value={open.scheduledFor ?? ''}
                    onChange={(e) => patch(open, e.target.value ? { scheduledFor: e.target.value } : { clearScheduled: true })} />
                </div>
              </div>
            )}
            {canManage && ['unassigned', 'assigned', 'in_progress'].includes(open.status) && (
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={ui.secondary} onClick={() => cancel(open)}>{t('Cancelar orden', 'Cancel order')}</button>
                <button type="button" className={ui.primary} onClick={() => setMode('complete')}>{t('Terminar', 'Finish')}</button>
              </div>
            )}
          </div>
        ))}
      </Modal>

      {showNew && <NewWorkOrderModal slug={slug} team={team} onClose={() => setShowNew(false)} onCreated={(o) => { setShowNew(false); setMode('view'); setOpen(o); void load(); }} />}
      {showSettings && <SettingsModal slug={slug} onClose={() => setShowSettings(false)} />}
    </div>
  );
}

function NewWorkOrderModal({ slug, team, onClose, onCreated }: { slug: string; team: TeamMemberLite[]; onClose: () => void; onCreated: (o: WorkOrder) => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [type, setType] = useState<WorkOrderType>('corrective');
  const [q, setQ] = useState('');
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [assetId, setAssetId] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledFor, setScheduledFor] = useState(todayIso());
  const [assigned, setAssigned] = useState('');
  const [down, setDown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      equipApi<AssetPage>(slug, `assets?pageSize=50${q ? `&q=${encodeURIComponent(q)}` : ''}`).then((p) => setAssets(p.items)).catch(() => setAssets([]));
    }, 250);
    return () => clearTimeout(id);
  }, [slug, q]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onCreated(await equipApi<WorkOrder>(slug, 'work-orders', 'POST', {
        type, assetId: assetId || undefined, description: description.trim() || undefined, scheduledFor: scheduledFor || undefined,
        assignedTeamMemberId: assigned || undefined, assetDown: type === 'corrective' && down,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('Nueva orden de servicio', 'New work order')} size="md">
      <div className="space-y-3">
        <div>
          <label className={ui.label}>{t('Tipo', 'Type')}</label>
          <div className="flex flex-wrap gap-2">
            {CREATE_TYPES.map((ty) => (
              <button key={ty} type="button" className={type === ty ? ui.chipOn : ui.chip} onClick={() => setType(ty)}>{WO_TYPE_LABEL[ty][language]}</button>
            ))}
          </div>
        </div>
        <div>
          <label className={ui.label}>{t('Equipo', 'Equipment')}</label>
          <input className={`${ui.input} mb-2`} placeholder={t('Busca por serie, producto o cliente', 'Search by serial, product or customer')} value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={ui.input} value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">{t('Sin equipo (servicio en el sitio)', 'No equipment (on-site service)')}</option>
            {assets.map((a) => <option key={a.id} value={a.id}>{a.itemName} · {a.serialNumber}{a.customerName ? ` · ${a.customerName}` : ''}</option>)}
          </select>
        </div>
        {type === 'corrective' && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={down} onChange={(e) => setDown(e.target.checked)} />
            {t('El equipo no funciona (queda caído hasta cerrar la orden)', 'The equipment is not working (shows as down until closed)')}
          </label>
        )}
        <div>
          <label className={ui.label}>{t('Qué pasa / qué hay que hacer', 'What happens / what to do')}</label>
          <textarea className={ui.input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ui.label}>{t('Fecha', 'Date')}</label>
            <input type="date" className={ui.input} value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Técnico', 'Technician')}</label>
            <select className={ui.input} value={assigned} onChange={(e) => setAssigned(e.target.value)}>
              <option value="">{t('Sin asignar', 'Unassigned')}</option>
              {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose}>{t('Cancelar', 'Cancel')}</button>
          <button type="button" className={ui.primary} onClick={save} disabled={saving}>{saving ? t('Guardando…', 'Saving…') : t('Crear orden', 'Create order')}</button>
        </div>
      </div>
    </Modal>
  );
}

function SettingsModal({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [days, setDays] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    equipApi<{ preventiveLeadDays: number }>(slug, 'work-orders/settings').then((s) => setDays(String(s.preventiveLeadDays))).catch(() => {});
  }, [slug]);

  const save = async () => {
    setError(null);
    try {
      await equipApi(slug, 'work-orders/settings', 'PUT', { preventiveLeadDays: Number(days) });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t('Ajustes de preventivos', 'Preventive settings')} size="sm">
      <div className="space-y-3">
        <label className={ui.label}>{t('Crear la orden preventiva con estos días de anticipación', 'Create the preventive order this many days ahead')}</label>
        <input inputMode="numeric" className={ui.input} value={days} onChange={(e) => { setDays(e.target.value); setSaved(false); }} />
        <p className={ui.muted}>{t('Cada mañana, desde las 7:00, se crea la preventiva de cada equipo cuyo próximo servicio cae dentro de estos días, y te llega un aviso.', 'Every morning from 7:00, a preventive order is created for each piece of equipment due within these days, and you get a notice.')}</p>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {saved && <p className="text-sm text-emerald-700 dark:text-emerald-400">{t('Guardado.', 'Saved.')}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose}>{t('Cerrar', 'Close')}</button>
          <button type="button" className={ui.primary} onClick={save}>{t('Guardar', 'Save')}</button>
        </div>
      </div>
    </Modal>
  );
}
