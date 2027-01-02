'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { Modal } from '@/components/ui/Modal';
import { ImportEquipmentModal } from './ImportEquipmentModal';
import {
  equipApi,
  EVENT_LABEL,
  formatDay,
  HEALTH_LABEL,
  HEALTH_REASON,
  loadTeam,
  OWNERSHIP_LABEL,
  RESULT_LABEL,
  searchCustomers,
  ui,
  type AssetDetail,
  type AssetPage,
  type CustomerLite,
  type CustomerSite,
  type Health,
  type Ownership,
  type QualityPlan,
  type TeamMemberLite,
} from '@/lib/equipment';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function HealthBadge({ health, language }: { health: Health; language: 'es' | 'en' }) {
  const h = HEALTH_LABEL[health] ?? HEALTH_LABEL.ok;
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${h.cls}`}>{h[language]}</span>;
}

// Lista de equipos con filtros (propiedad, salud, búsqueda) y la ficha de cada uno.
export function AssetsPanel({ slug, canManage }: { slug: string; canManage: boolean }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [data, setData] = useState<AssetPage | null>(null);
  const [q, setQ] = useState('');
  const [ownership, setOwnership] = useState<'' | Ownership>('');
  const [health, setHealth] = useState<'' | Health>('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [demo, setDemo] = useState<{ loaded: boolean } | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  const loadDemo = useCallback(async () => {
    try { setDemo(await equipApi<{ loaded: boolean }>(slug, 'equipment-demo')); } catch { setDemo(null); }
  }, [slug]);
  useEffect(() => { void loadDemo(); }, [loadDemo]);

  const toggleDemo = async () => {
    const removing = demo?.loaded;
    if (removing && !window.confirm(t('¿Quitar el ejemplo? Se borran el equipo de ejemplo, sus tres series, su renta, su preventivo, su plan y el cliente de ejemplo (si no lo usaste para algo real).', 'Remove the sample? This deletes the sample product, its three serials, its rental, its preventive, its plan and the sample customer (if you did not use it for anything real).'))) return;
    setDemoBusy(true);
    try {
      setDemo(await equipApi<{ loaded: boolean }>(slug, 'equipment-demo', removing ? 'DELETE' : 'POST'));
      setError(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDemoBusy(false);
    }
  };

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), pageSize: '50' });
    if (q.trim()) qs.set('q', q.trim());
    if (ownership) qs.set('ownership', ownership);
    if (health) qs.set('health', health);
    try {
      setData(await equipApi<AssetPage>(slug, `assets?${qs}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [slug, q, ownership, health, page]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 250);
    return () => clearTimeout(id);
  }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className={`${ui.input} max-w-xs`} placeholder={t('Serie, producto o cliente', 'Serial, product or customer')} value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select className={`${ui.input} w-auto`} value={ownership} onChange={(e) => { setOwnership(e.target.value as Ownership | ''); setPage(1); }}>
          <option value="">{t('Todos', 'All')}</option>
          {(Object.keys(OWNERSHIP_LABEL) as Ownership[]).map((o) => <option key={o} value={o}>{OWNERSHIP_LABEL[o][language]}</option>)}
        </select>
        <select className={`${ui.input} w-auto`} value={health} onChange={(e) => { setHealth(e.target.value as Health | ''); setPage(1); }}>
          <option value="">{t('Cualquier salud', 'Any health')}</option>
          {(Object.keys(HEALTH_LABEL) as Health[]).map((h) => <option key={h} value={h}>{HEALTH_LABEL[h][language]}</option>)}
        </select>
        {canManage && <button type="button" className={ui.secondary} onClick={() => setImporting(true)}>{t('Cargar por CSV', 'Load from CSV')}</button>}
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {data && data.items.length === 0 && !q && !ownership && !health && (
        <div className={ui.card}>
          <p className="text-sm">{t('Aún no hay equipos.', 'No equipment yet.')}</p>
          <p className={ui.muted}>{t('Un equipo nace al recibir un producto con rastreo por serie en Inventario → Recepciones.', 'Equipment appears when you receive a serial-tracked product in Inventory → Receipts.')}</p>
          {canManage && demo && !demo.loaded && (
            <button type="button" className={`${ui.secondary} mt-3`} onClick={toggleDemo} disabled={demoBusy}>
              {demoBusy ? t('Cargando…', 'Loading…') : t('Cargar un ejemplo', 'Load a sample')}
            </button>
          )}
        </div>
      )}
      {canManage && demo?.loaded && (
        <p className={ui.muted}>
          {t('Estás viendo datos de ejemplo.', 'You are seeing sample data.')}{' '}
          <button type="button" className="underline" onClick={toggleDemo} disabled={demoBusy}>{demoBusy ? t('Quitando…', 'Removing…') : t('Quitar ejemplo', 'Remove sample')}</button>
        </p>
      )}
      <div className="space-y-2">
        {data?.items.map((a) => (
          <button key={a.id} type="button" className={`${ui.card} flex w-full flex-wrap items-center justify-between gap-2 text-left`} onClick={() => setOpenId(a.id)}>
            <div className="min-w-0">
              <p className="font-semibold">{a.itemName} · {a.serialNumber}{a.isDemo ? ' · demo' : ''}</p>
              <p className={ui.muted}>
                {OWNERSHIP_LABEL[a.ownership]?.[language]}
                {a.customerName ? ` · ${a.customerName}` : ''}{a.siteName ? ` · ${a.siteName}` : ''}
                {a.nextServiceDue ? ` · ${t('Próximo servicio', 'Next service')} ${formatDay(a.nextServiceDue, language)}` : ''}
                {a.underWarranty ? ` · ${t('En garantía', 'Under warranty')}` : ''}
              </p>
            </div>
            <HealthBadge health={a.health} language={language} />
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t('Página anterior', 'Previous page')}><ChevronLeft className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
          <span className={ui.muted}>{page} / {pages}</span>
          <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label={t('Página siguiente', 'Next page')}><ChevronRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
        </div>
      )}
      {importing && <ImportEquipmentModal slug={slug} onClose={() => setImporting(false)} onDone={() => { void load(); void loadDemo(); }} />}
      {openId && <AssetModal slug={slug} assetId={openId} canManage={canManage} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}

function AssetModal({ slug, assetId, canManage, onClose, onChanged }: { slug: string; assetId: string; canManage: boolean; onClose: () => void; onChanged: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [d, setD] = useState<AssetDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await equipApi<AssetDetail>(slug, `assets/${assetId}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [slug, assetId]);

  useEffect(() => { void load(); }, [load]);

  const addNote = async () => {
    if (!note.trim()) return;
    try {
      setD(await equipApi<AssetDetail>(slug, `assets/${assetId}/notes`, 'POST', { notes: note.trim() }));
      setNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const a = d?.asset;
  return (
    <Modal isOpen onClose={onClose} title={a ? `${a.itemName} · ${a.serialNumber}` : t('Equipo', 'Equipment')} size="lg">
      {!d || !a ? <p className={ui.muted}>{error ?? t('Cargando…', 'Loading…')}</p> : editing ? (
        <AssetEditForm slug={slug} detail={d} onCancel={() => setEditing(false)} onSaved={(nd) => { setD(nd); setEditing(false); onChanged(); }} />
      ) : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <HealthBadge health={a.health} language={language} />
            {(d.healthReasons ?? []).map((r) => <span key={r} className={ui.muted}>· {HEALTH_REASON[r]?.[language] ?? r}</span>)}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Field label={t('Propiedad', 'Ownership')} value={OWNERSHIP_LABEL[a.ownership]?.[language]} />
            <Field label={t('Cliente', 'Customer')} value={a.customerName} />
            <Field label={t('Sede', 'Site')} value={a.siteName} />
            <Field label={t('Ubicación', 'Location')} value={a.locationNote} />
            <Field label={t('Responsable', 'Responsible')} value={d.responsibleName} />
            <Field label={t('Instalado el', 'Installed on')} value={formatDay(a.installedAt, language)} />
            <Field label={t('Garantía hasta', 'Warranty until')} value={formatDay(a.warrantyUntil, language)} />
            <Field label={t('Plan de Calidad', 'Quality plan')} value={d.qualityPlanName ? `${d.qualityPlanName}${d.qualityPlanIsOwn ? ` (${t('propio', 'own')})` : ''}` : null} />
            <Field label={t('Próximo servicio', 'Next service')} value={a.nextServiceDue ? `${formatDay(a.nextServiceDue, language)}${d.serviceOverdue ? ` · ${t('vencido', 'overdue')}` : ''}` : null} />
          </dl>
          {canManage && <button type="button" className={ui.secondary} onClick={() => setEditing(true)}>{t('Editar', 'Edit')}</button>}

          <section>
            <h4 className="mb-2 font-semibold">{t('Inspecciones', 'Inspections')}</h4>
            {(d.inspections ?? []).length === 0 ? <p className={ui.muted}>{t('Sin inspecciones.', 'No inspections.')}</p> : (
              <ul className="space-y-1">
                {d.inspections!.map((i) => (
                  <li key={i.id}>
                    {formatDay(i.inspectedAt, language)} · {i.planName ?? t('Suelta', 'Ad hoc')} · <span className={RESULT_LABEL[i.result]?.cls}>{RESULT_LABEL[i.result]?.[language]}</span>
                    {i.doneByName ? <span className={ui.muted}> · {i.doneByName}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h4 className="mb-2 font-semibold">{t('Bitácora', 'Log')}</h4>
            {canManage && (
              <div className="mb-2 flex gap-2">
                <input className={ui.input} placeholder={t('Agregar una nota', 'Add a note')} value={note} onChange={(e) => setNote(e.target.value)} />
                <button type="button" className={ui.secondary} onClick={addNote}>{t('Guardar', 'Save')}</button>
              </div>
            )}
            <ul className="space-y-1">
              {d.events.map((e) => (
                <li key={e.id}>
                  <span className={ui.muted}>{formatDay(e.occurredAt, language)}</span> · {EVENT_LABEL[e.type]?.[language] ?? e.type}
                  {e.customerName ? ` · ${e.customerName}` : ''}{e.siteName ? ` · ${e.siteName}` : ''}{e.notes ? ` — ${e.notes}` : ''}
                </li>
              ))}
            </ul>
          </section>
          {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        </div>
      )}
    </Modal>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className={ui.muted}>{label}</dt>
      <dd>{value && value !== '—' ? value : '—'}</dd>
    </div>
  );
}

function AssetEditForm({ slug, detail, onCancel, onSaved }: { slug: string; detail: AssetDetail; onCancel: () => void; onSaved: (d: AssetDetail) => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const a = detail.asset;
  const [customers, setCustomers] = useState<CustomerLite[]>(a.customerId ? [{ id: a.customerId, name: a.customerName ?? '' }] : []);
  const [customerQ, setCustomerQ] = useState('');
  const [customerId, setCustomerId] = useState(a.customerId ?? '');
  const [sites, setSites] = useState<CustomerSite[]>([]);
  const [siteId, setSiteId] = useState(a.customerSiteId ?? '');
  const [team, setTeam] = useState<TeamMemberLite[]>([]);
  const [responsible, setResponsible] = useState(detail.responsibleTeamMemberId ?? '');
  const [plans, setPlans] = useState<QualityPlan[]>([]);
  const [planId, setPlanId] = useState(detail.qualityPlanIsOwn ? detail.qualityPlanId ?? '' : '');
  const [location, setLocation] = useState(a.locationNote ?? '');
  const [installedAt, setInstalledAt] = useState(a.installedAt ?? '');
  const [warranty, setWarranty] = useState(a.warrantyUntil ?? '');
  const [outOfService, setOutOfService] = useState(a.healthOverride === 'out_of_service');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canHaveCustomer = a.status !== 'in_stock';

  useEffect(() => { void loadTeam(slug).then(setTeam); }, [slug]);
  useEffect(() => { equipApi<QualityPlan[]>(slug, 'quality-plans').then(setPlans).catch(() => setPlans([])); }, [slug]);
  useEffect(() => {
    if (!customerQ.trim()) return;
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
      const body: Record<string, unknown> = { locationNote: location };
      if (canHaveCustomer) {
        if (!customerId && a.customerId) body.clearCustomer = true;
        else if (customerId && customerId !== a.customerId) body.customerId = customerId;
      }
      if (!siteId && a.customerSiteId) body.clearSite = true;
      else if (siteId && siteId !== a.customerSiteId) body.customerSiteId = siteId;
      if (!responsible && detail.responsibleTeamMemberId) body.clearResponsible = true;
      else if (responsible) body.responsibleTeamMemberId = responsible;
      if (!installedAt && a.installedAt) body.clearInstalledAt = true;
      else if (installedAt) body.installedAt = installedAt;
      if (!warranty && a.warrantyUntil) body.clearWarranty = true;
      else if (warranty) body.warrantyUntil = warranty;
      if (outOfService) body.healthOverride = 'out_of_service';
      else if (a.healthOverride) body.clearHealthOverride = true;
      if (!planId && detail.qualityPlanIsOwn) body.clearQualityPlan = true;
      else if (planId) body.qualityPlanId = planId;
      onSaved(await equipApi<AssetDetail>(slug, `assets/${a.id}`, 'PATCH', body));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      {canHaveCustomer ? (
        <div>
          <label className={ui.label}>{t('Cliente', 'Customer')}</label>
          <input className={`${ui.input} mb-2`} placeholder={t('Buscar cliente', 'Search customer')} value={customerQ} onChange={(e) => setCustomerQ(e.target.value)} />
          <select className={ui.input} value={customerId} onChange={(e) => { setCustomerId(e.target.value); setSiteId(''); }}>
            <option value="">{t('Sin cliente', 'No customer')}</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      ) : <p className={ui.muted}>{t('Está en bodega: sale a un cliente con una venta o una renta.', 'It is in the warehouse: it goes to a customer through a sale or a rental.')}</p>}
      {customerId && (
        <div>
          <label className={ui.label}>{t('Sede', 'Site')}</label>
          <select className={ui.input} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            <option value="">{t('Sin sede', 'No site')}</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {sites.length === 0 && <p className={ui.muted}>{t('Este cliente no tiene sedes: créalas en Clientes.', 'This customer has no sites: add them in Customers.')}</p>}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={ui.label}>{t('Ubicación dentro de la sede', 'Location within the site')}</label>
          <input className={ui.input} value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div>
          <label className={ui.label}>{t('Responsable', 'Responsible')}</label>
          <select className={ui.input} value={responsible} onChange={(e) => setResponsible(e.target.value)}>
            <option value="">—</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className={ui.label}>{t('Instalado el', 'Installed on')}</label>
          <input type="date" className={ui.input} value={installedAt} onChange={(e) => setInstalledAt(e.target.value)} />
        </div>
        <div>
          <label className={ui.label}>{t('Garantía hasta', 'Warranty until')}</label>
          <input type="date" className={ui.input} value={warranty} onChange={(e) => setWarranty(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={ui.label}>{t('Plan de Calidad propio', 'Own quality plan')}</label>
        <select className={ui.input} value={planId} onChange={(e) => setPlanId(e.target.value)}>
          <option value="">{t('El del producto', 'The product default')}</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.intervalDays ? ` · ${p.intervalDays} ${t('días', 'days')}` : ''}</option>)}
        </select>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={outOfService} onChange={(e) => setOutOfService(e.target.checked)} />
        {t('Fuera de uso', 'Out of service')}
      </label>
      {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={ui.secondary} onClick={onCancel}>{t('Cancelar', 'Cancel')}</button>
        <button type="button" className={ui.primary} onClick={save} disabled={saving}>{saving ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}</button>
      </div>
    </div>
  );
}
