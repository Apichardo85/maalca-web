'use client';

// Registro de servicios (ServiceLog.cs en maalca-api): historial del mes con correcciones y la configuración de
// qué se cuenta. Genérico para cualquier negocio; en Community nace con una demo (Comida sentada + Ropero).

import { buttonClasses } from '@/components/ds/Button';
import { Calculator, StickyNote, Globe, X, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { readApiError } from '@/lib/receivables';
import {
  PUBLIC_THRESHOLD,
  UNIT_LABELS,
  countKey,
  pickName,
  type ServiceCategoryGroup,
  type ServiceSession,
  type ServiceType,
  type ServiceUnit,
} from '@/lib/service-log';

interface Props {
  slug: string;
  canEdit: boolean;
  initialGroups: ServiceCategoryGroup[];
  initialTypes: ServiceType[];
  initialSessions: ServiceSession[];
  programs: Array<{ id: string; title: string }>;
  /** yyyy-MM del historial inicial. */
  initialMonth: string;
}

interface TypeForm {
  id: string | null;
  name: string;
  nameEn: string;
  unit: ServiceUnit;
  categoryGroupId: string;
  communityProgramId: string;
  tracksRepeats: boolean;
  isPublicCounter: boolean;
  isActive: boolean;
}

interface GroupForm {
  id: string | null;
  name: string;
  nameEn: string;
  categories: Array<{ id: string | null; name: string; nameEn: string }>;
}

const emptyType = (): TypeForm => ({
  id: null, name: '', nameEn: '', unit: 'meal', categoryGroupId: '', communityProgramId: '',
  tracksRepeats: false, isPublicCounter: false, isActive: true,
});

function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  const from = `${month}-01`;
  const last = new Date(y, m, 0).getDate();
  return { from, to: `${month}-${String(last).padStart(2, '0')}` };
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function ServiciosContent({ slug, canEdit, initialGroups, initialTypes, initialSessions, programs, initialMonth }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<'history' | 'config'>(searchParams.get('tab') === 'config' && canEdit ? 'config' : 'history');
  const [groups, setGroups] = useState(initialGroups);
  const [types, setTypes] = useState(initialTypes);
  const [sessions, setSessions] = useState(initialSessions);
  const [month, setMonth] = useState(initialMonth);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, { count: string; repeats: string }>>({});
  const [typeForm, setTypeForm] = useState<TypeForm | null>(null);
  const [groupForm, setGroupForm] = useState<GroupForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
  const ghost = buttonClasses('secondary', 'sm');
  const primary = buttonClasses('primary', 'md');

  const typeById = useMemo(() => Object.fromEntries(types.map((t) => [t.id, t])), [types]);
  const categoryName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of groups) for (const c of g.categories) map[c.id] = pickName(language, c.name, c.nameEn);
    return map;
  }, [groups, language]);

  // Totales del mes por servicio y categoría: lo que hoy se copia a mano al reporte del financiador.
  const monthSummary = useMemo(() => {
    const byType = new Map<string, { total: number; repeats: number; days: number; byCat: Record<string, number>; demo: boolean }>();
    for (const s of sessions) {
      const row = byType.get(s.serviceTypeId) ?? { total: 0, repeats: 0, days: 0, byCat: {}, demo: false };
      row.total += s.total;
      row.repeats += s.totalRepeats;
      row.days += 1;
      row.demo ||= s.isDemo;
      for (const c of s.counts) row.byCat[countKey(c.categoryId)] = (row.byCat[countKey(c.categoryId)] ?? 0) + c.count;
      byType.set(s.serviceTypeId, row);
    }
    return [...byType.entries()];
  }, [sessions]);

  async function loadMonth(next: string) {
    setMonth(next);
    setLoadingMonth(true);
    try {
      const { from, to } = monthRange(next);
      const res = await fetch(`/api/space/${slug}/service-log/sessions?from=${from}&to=${to}`, { cache: 'no-store' });
      if (res.ok) setSessions(await res.json());
      else toast.error(await readApiError(res, getText('No se pudo cargar el mes.', "Couldn't load the month.")));
    } catch {
      toast.error(getText('No se pudo cargar el mes.', "Couldn't load the month."));
    } finally {
      setLoadingMonth(false);
    }
  }

  async function saveCorrection(s: ServiceSession) {
    const counts = Object.entries(edits)
      .filter(([k]) => k.startsWith(`${s.id}|`))
      .map(([k, v]) => {
        const catKey = k.split('|')[1];
        return {
          categoryId: catKey === '_total' ? null : catKey,
          count: Math.max(0, Number(v.count) || 0),
          repeats: Math.max(0, Number(v.repeats) || 0),
          clientUpdatedAt: new Date().toISOString(),
        };
      });
    if (counts.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/service-log/sessions/${s.id}/counts`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ counts }),
      });
      if (!res.ok) {
        toast.error(await readApiError(res, getText('No se pudo corregir.', "Couldn't correct it.")));
        return;
      }
      const updated = (await res.json()) as ServiceSession;
      setSessions((list) => list.map((x) => (x.id === updated.id ? updated : x)));
      setEdits((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`${s.id}|`))));
      toast.success(getText('Corregido.', 'Corrected.'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSession(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/service-log/sessions/${id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        toast.error(await readApiError(res, getText('No se pudo borrar.', "Couldn't delete.")));
        return;
      }
      setSessions((list) => list.filter((x) => x.id !== id));
      setConfirmDelete(null);
    } finally {
      setBusy(false);
    }
  }

  async function saveType() {
    if (!typeForm || !typeForm.name.trim()) return;
    setBusy(true);
    try {
      const body = {
        name: typeForm.name.trim(),
        nameEn: typeForm.nameEn.trim() || null,
        unit: typeForm.unit,
        categoryGroupId: typeForm.categoryGroupId || null,
        communityProgramId: typeForm.communityProgramId || null,
        tracksRepeats: typeForm.tracksRepeats,
        isPublicCounter: typeForm.isPublicCounter,
        isActive: typeForm.isActive,
      };
      const res = await fetch(
        typeForm.id ? `/api/space/${slug}/service-log/types/${typeForm.id}` : `/api/space/${slug}/service-log/types`,
        { method: typeForm.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      );
      if (!res.ok) {
        toast.error(await readApiError(res, getText('No se pudo guardar el servicio.', "Couldn't save the service.")));
        return;
      }
      const saved = (await res.json()) as ServiceType;
      setTypes((list) => (typeForm.id ? list.map((t) => (t.id === saved.id ? saved : t)) : [...list, saved]));
      setTypeForm(null);
    } finally {
      setBusy(false);
    }
  }

  async function deleteType(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/service-log/types/${id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        toast.error(await readApiError(res, getText('No se pudo borrar.', "Couldn't delete.")));
        return;
      }
      // Con historial el API lo apaga en vez de borrarlo: se recarga para mostrar lo que quedó.
      const list = await fetch(`/api/space/${slug}/service-log/types`, { cache: 'no-store' });
      if (list.ok) setTypes(await list.json());
      setConfirmDelete(null);
    } finally {
      setBusy(false);
    }
  }

  async function moveType(id: string, delta: -1 | 1) {
    const ordered = [...types].sort((a, b) => a.sortOrder - b.sortOrder);
    const i = ordered.findIndex((t) => t.id === id);
    const j = i + delta;
    if (j < 0 || j >= ordered.length) return;
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    const next = ordered.map((t, idx) => ({ ...t, sortOrder: idx }));
    setTypes(next);
    await fetch(`/api/space/${slug}/service-log/types/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: next.map((t) => t.id) }),
    }).catch(() => null);
  }

  async function saveGroup() {
    if (!groupForm || !groupForm.name.trim()) return;
    const categories = groupForm.categories.filter((c) => c.name.trim());
    if (categories.length === 0) {
      toast.error(getText('Agrega al menos una categoría.', 'Add at least one category.'));
      return;
    }
    setBusy(true);
    try {
      const body = {
        name: groupForm.name.trim(),
        nameEn: groupForm.nameEn.trim() || null,
        categories: categories.map((c) => ({ id: c.id, name: c.name.trim(), nameEn: c.nameEn.trim() || null })),
      };
      const res = await fetch(
        groupForm.id ? `/api/space/${slug}/service-log/groups/${groupForm.id}` : `/api/space/${slug}/service-log/groups`,
        { method: groupForm.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      );
      if (!res.ok) {
        toast.error(await readApiError(res, getText('No se pudo guardar el grupo.', "Couldn't save the group.")));
        return;
      }
      const saved = (await res.json()) as ServiceCategoryGroup;
      setGroups((list) => (groupForm.id ? list.map((g) => (g.id === saved.id ? saved : g)) : [...list, saved]));
      setGroupForm(null);
    } finally {
      setBusy(false);
    }
  }

  async function deleteGroup(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/space/${slug}/service-log/groups/${id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        toast.error(await readApiError(res, getText('No se pudo borrar el grupo.', "Couldn't delete the group.")));
        return;
      }
      setGroups((list) => list.filter((g) => g.id !== id));
      setConfirmDelete(null);
    } finally {
      setBusy(false);
    }
  }

  // Filas para corregir un día: todas las categorías activas del servicio (aunque no se hayan tocado) más las que
  // tengan conteo; sin categorías, el total.
  function sessionRows(s: ServiceSession) {
    const t = typeById[s.serviceTypeId];
    const group = t?.categoryGroupId ? groups.find((g) => g.id === t.categoryGroupId) : null;
    const ids: Array<string | null> = group
      ? group.categories.filter((c) => c.isActive || s.counts.some((x) => x.categoryId === c.id)).map((c) => c.id)
      : [null];
    for (const c of s.counts) if (!ids.includes(c.categoryId)) ids.push(c.categoryId);
    return ids.map((id) => s.counts.find((c) => c.categoryId === id) ?? { categoryId: id, count: 0, repeats: 0, clientUpdatedAt: '' });
  }

  const monthLabel = (() => {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', { month: 'long', year: 'numeric' });
  })();
  const sortedTypes = [...types].sort((a, b) => a.sortOrder - b.sortOrder);
  const hasDemo = sessions.some((s) => s.isDemo) || types.some((t) => t.isDemo);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{getText('Registro de servicios', 'Service log')}</h1>
        <Link href={`/space/${slug}/contador`} className={primary}>
          <Calculator className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {getText('Abrir contador', 'Open counter')}
        </Link>
      </div>

      <ModuleIntro
        id="servicelog"
        className="mt-3"
        summary={getText(
          'Cuenta lo que tu organización hace cada día (comidas, visitas, asistencia) sin pedir nombres. De aquí salen las cifras de tu página y lo que reportas a quien te financia.',
          'Count what your organization does every day (meals, visits, attendance) without asking for names. Your page numbers and funder reports come from here.',
        )}
        steps={[
          getText('En Configuración define qué servicios cuentas y sus categorías (por ejemplo, por edad).', 'In Settings, define which services you count and their categories (for example, by age).'),
          getText('El día del servicio, abre el Contador en la tablet y toca un botón por cada persona.', 'On service day, open the Counter on the tablet and tap a button for each person.'),
          getText(`Marca un servicio como público y tu página mostrará el total del mes (a partir de ${PUBLIC_THRESHOLD}).`, `Mark a service as public and your page shows the month's total (from ${PUBLIC_THRESHOLD} up).`),
        ]}
      />

      {hasDemo && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          {getText(
            'Lo marcado como "demo" es de ejemplo: nunca sale en tu página pública. Bórralo cuando empieces a contar de verdad.',
            'Anything marked "demo" is an example: it never shows on your public page. Delete it once you start counting for real.',
          )}
        </p>
      )}

      {canEdit && (
        <div className="mt-4 flex gap-2">
          {(['history', 'config'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? 'bg-brand-primary/10 text-brand-primary' : 'text-gray-600 hover:bg-gray-100 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}
            >
              {k === 'history' ? getText('Historial', 'History') : getText('Configuración', 'Settings')}
            </button>
          ))}
        </div>
      )}

      {/* ── Historial ── */}
      {tab === 'history' && (
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" onClick={() => loadMonth(shiftMonth(month, -1))} disabled={loadingMonth} aria-label={getText('Mes anterior', 'Previous month')}><ChevronLeft className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
            <p className="text-sm font-semibold capitalize">{monthLabel}{loadingMonth ? ' …' : ''}</p>
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" onClick={() => loadMonth(shiftMonth(month, 1))} disabled={loadingMonth} aria-label={getText('Mes siguiente', 'Next month')}><ChevronRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
          </div>

          {monthSummary.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {monthSummary.map(([typeId, row]) => {
                const t = typeById[typeId];
                const group = t?.categoryGroupId ? groups.find((g) => g.id === t.categoryGroupId) : null;
                return (
                  <div key={typeId} className="rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
                    <p className="text-sm font-semibold">{t ? pickName(language, t.name, t.nameEn) : '—'}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{row.total}</p>
                    <p className="text-xs text-gray-500 dark:text-neutral-400">
                      {row.days} {getText(row.days === 1 ? 'día' : 'días', row.days === 1 ? 'day' : 'days')}
                      {row.repeats > 0 ? ` · +${row.repeats} ${getText('repeticiones (no suman)', 'repeats (not added)')}` : ''}
                    </p>
                    {group && (
                      <ul className="mt-2 space-y-0.5 text-xs text-gray-600 dark:text-neutral-300">
                        {group.categories.map((c) => (
                          <li key={c.id} className="flex justify-between">
                            <span>{pickName(language, c.name, c.nameEn)}</span>
                            <span className="tabular-nums">{row.byCat[c.id] ?? 0}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {sessions.length === 0 ? (
            <p className="mt-6 text-center text-sm text-gray-500 dark:text-neutral-400">
              {getText('Sin servicios registrados este mes.', 'No services recorded this month.')}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {sessions.map((s) => {
                const isOpen = expanded === s.id;
                const t = typeById[s.serviceTypeId];
                return (
                  <div key={s.id} className="rounded-xl border border-gray-200 dark:border-neutral-800">
                    <button type="button" onClick={() => setExpanded(isOpen ? null : s.id)} className="flex w-full items-center justify-between gap-3 p-3 text-left">
                      <span>
                        <span className="block text-sm font-semibold">
                          {pickName(language, s.serviceName, s.serviceNameEn)}
                          {s.isDemo && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">demo</span>}
                          {!s.closedAt && <span className="ml-2 rounded bg-green-100 px-1.5 py-0.5 text-xs font-bold uppercase text-green-800 dark:bg-green-900/40 dark:text-green-300">{getText('abierto', 'open')}</span>}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-neutral-400">
                          {s.serviceDate}{s.openedByEmail ? ` · ${s.openedByEmail}` : ''}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-lg font-bold tabular-nums">{s.total}</span>
                        {s.totalRepeats > 0 && <span className="block text-xs text-gray-500">+{s.totalRepeats} rep.</span>}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="border-t border-gray-200 p-3 dark:border-neutral-800">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs text-gray-500 dark:text-neutral-400">
                              <th className="pb-1 font-medium">{getText('Categoría', 'Category')}</th>
                              <th className="pb-1 font-medium">{getText('Conteo', 'Count')}</th>
                              {t?.tracksRepeats && <th className="pb-1 font-medium">{getText('Repeticiones', 'Repeats')}</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {sessionRows(s).map((c) => {
                              const k = `${s.id}|${countKey(c.categoryId)}`;
                              const e = edits[k];
                              return (
                                <tr key={k}>
                                  <td className="py-1">{c.categoryId ? categoryName[c.categoryId] ?? '—' : getText('Total', 'Total')}</td>
                                  <td className="py-1">
                                    {canEdit ? (
                                      <input
                                        className={`${input} w-24`}
                                        inputMode="numeric"
                                        value={e?.count ?? String(c.count)}
                                        onChange={(ev) => setEdits({ ...edits, [k]: { count: ev.target.value, repeats: e?.repeats ?? String(c.repeats) } })}
                                      />
                                    ) : (
                                      <span className="tabular-nums">{c.count}</span>
                                    )}
                                  </td>
                                  {t?.tracksRepeats && (
                                    <td className="py-1">
                                      {canEdit ? (
                                        <input
                                          className={`${input} w-24`}
                                          inputMode="numeric"
                                          value={e?.repeats ?? String(c.repeats)}
                                          onChange={(ev) => setEdits({ ...edits, [k]: { count: e?.count ?? String(c.count), repeats: ev.target.value } })}
                                        />
                                      ) : (
                                        <span className="tabular-nums">{c.repeats}</span>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        {s.notes && <p className="mt-2 flex items-start gap-1.5 text-xs text-gray-600 dark:text-neutral-300"><StickyNote className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> <span>{s.notes}</span></p>}
                        {canEdit && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button type="button" className={primary} disabled={busy || !Object.keys(edits).some((k) => k.startsWith(`${s.id}|`))} onClick={() => saveCorrection(s)}>
                              {getText('Guardar corrección', 'Save correction')}
                            </button>
                            {confirmDelete === s.id ? (
                              <>
                                <button type="button" className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" disabled={busy} onClick={() => deleteSession(s.id)}>
                                  {getText('Sí, borrar este día', 'Yes, delete this day')}
                                </button>
                                <button type="button" className="rounded-lg px-3 py-2 text-sm text-gray-500" onClick={() => setConfirmDelete(null)}>{getText('Cancelar', 'Cancel')}</button>
                              </>
                            ) : (
                              <button type="button" className="rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => setConfirmDelete(s.id)}>
                                {getText('Borrar', 'Delete')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Configuración ── */}
      {tab === 'config' && canEdit && (
        <div className="mt-4 space-y-8">
          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{getText('Servicios que se cuentan', 'Counted services')}</h2>
              {!typeForm && <button type="button" className={ghost} onClick={() => setTypeForm(emptyType())}>+ {getText('Servicio', 'Service')}</button>}
            </div>
            <div className="mt-3 space-y-2">
              {sortedTypes.map((t, i) => (
                <div key={t.id} className={`rounded-xl border border-gray-200 p-3 dark:border-neutral-800 ${t.isActive ? '' : 'opacity-60'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {pickName(language, t.name, t.nameEn)}
                        {t.isDemo && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">demo</span>}
                        {!t.isActive && <span className="ml-2 text-xs font-normal text-gray-500">({getText('apagado', 'off')})</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                        {getText(UNIT_LABELS[t.unit].es, UNIT_LABELS[t.unit].en)}
                        {t.categoryGroupId ? ` · ${pickName(language, groups.find((g) => g.id === t.categoryGroupId)?.name ?? '', groups.find((g) => g.id === t.categoryGroupId)?.nameEn)}` : ` · ${getText('sin categorías', 'no categories')}`}
                        {t.tracksRepeats ? ` · ${getText('repeticiones aparte', 'repeats apart')}` : ''}
                        {t.isPublicCounter ? <> · <span className="inline-flex items-center gap-1.5"><Globe className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {getText('en tu página', 'on your page')}</span></> : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" disabled={i === 0} onClick={() => moveType(t.id, -1)} aria-label={getText('Subir', 'Move up')}><ChevronUp className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                      <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-surface-muted disabled:opacity-40" disabled={i === sortedTypes.length - 1} onClick={() => moveType(t.id, 1)} aria-label={getText('Bajar', 'Move down')}><ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /></button>
                      <button type="button" className={ghost} onClick={() => setTypeForm({
                        id: t.id, name: t.name, nameEn: t.nameEn ?? '', unit: t.unit, categoryGroupId: t.categoryGroupId ?? '',
                        communityProgramId: t.communityProgramId ?? '', tracksRepeats: t.tracksRepeats, isPublicCounter: t.isPublicCounter, isActive: t.isActive,
                      })}>{getText('Editar', 'Edit')}</button>
                      {confirmDelete === t.id ? (
                        <button type="button" className="px-2 text-xs font-semibold text-red-600" disabled={busy} onClick={() => deleteType(t.id)}>{getText('Confirmar', 'Confirm')}</button>
                      ) : (
                        <button type="button" className="px-2 text-xs font-medium text-red-600" onClick={() => setConfirmDelete(t.id)}>{getText('Quitar', 'Remove')}</button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {types.length === 0 && !typeForm && (
                <p className="text-sm text-gray-500 dark:text-neutral-400">{getText('Aún no hay servicios.', 'No services yet.')}</p>
              )}
            </div>

            {typeForm && (
              <div className="mt-3 space-y-3 rounded-xl border border-dashed border-gray-300 p-3 dark:border-neutral-700">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={input} maxLength={120} placeholder={getText('Nombre (ej. Comida sentada)', 'Name (e.g. Sit-down meal)')} value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} />
                  <input className={input} maxLength={120} placeholder={getText('Nombre en inglés (opcional)', 'English name (optional)')} value={typeForm.nameEn} onChange={(e) => setTypeForm({ ...typeForm, nameEn: e.target.value })} />
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="text-xs text-gray-600 dark:text-neutral-300">
                    {getText('Qué se cuenta', 'What is counted')}
                    <select className={`${input} mt-1`} value={typeForm.unit} onChange={(e) => setTypeForm({ ...typeForm, unit: e.target.value as ServiceUnit })}>
                      {(Object.keys(UNIT_LABELS) as ServiceUnit[]).map((u) => <option key={u} value={u}>{getText(UNIT_LABELS[u].es, UNIT_LABELS[u].en)}</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-gray-600 dark:text-neutral-300">
                    {getText('Categorías', 'Categories')}
                    <select className={`${input} mt-1`} value={typeForm.categoryGroupId} onChange={(e) => setTypeForm({ ...typeForm, categoryGroupId: e.target.value })}>
                      <option value="">{getText('Sin categorías (un total)', 'No categories (one total)')}</option>
                      {groups.map((g) => <option key={g.id} value={g.id}>{pickName(language, g.name, g.nameEn)}</option>)}
                    </select>
                  </label>
                  {programs.length > 0 && (
                    <label className="text-xs text-gray-600 dark:text-neutral-300">
                      {getText('Programa (opcional)', 'Program (optional)')}
                      <select className={`${input} mt-1`} value={typeForm.communityProgramId} onChange={(e) => setTypeForm({ ...typeForm, communityProgramId: e.target.value })}>
                        <option value="">—</option>
                        {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={typeForm.tracksRepeats} onChange={(e) => setTypeForm({ ...typeForm, tracksRepeats: e.target.checked })} />
                  <span>{getText('Llevar las repeticiones aparte (segundos platos). No suman al total.', 'Track repeats separately (second helpings). They do not add to the total.')}</span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={typeForm.isPublicCounter} onChange={(e) => setTypeForm({ ...typeForm, isPublicCounter: e.target.checked })} />
                  <span>{getText(`Mostrar el total del mes en mi página (desde ${PUBLIC_THRESHOLD}).`, `Show the month's total on my page (from ${PUBLIC_THRESHOLD} up).`)}</span>
                </label>
                {typeForm.id && (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={typeForm.isActive} onChange={(e) => setTypeForm({ ...typeForm, isActive: e.target.checked })} />
                    <span>{getText('Activo (aparece en el contador)', 'Active (shows on the counter)')}</span>
                  </label>
                )}
                <div className="flex gap-2">
                  <button type="button" className={primary} disabled={busy || !typeForm.name.trim()} onClick={saveType}>{getText('Guardar', 'Save')}</button>
                  <button type="button" className="rounded-lg px-3 py-2 text-sm text-gray-500" onClick={() => setTypeForm(null)}>{getText('Cancelar', 'Cancel')}</button>
                </div>
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{getText('Grupos de categorías', 'Category groups')}</h2>
              {!groupForm && (
                <button type="button" className={ghost} onClick={() => setGroupForm({ id: null, name: '', nameEn: '', categories: [{ id: null, name: '', nameEn: '' }] })}>
                  + {getText('Grupo', 'Group')}
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
              {getText('Se definen una vez y se usan en varios servicios. Ej.: Edad → Niño 0–17, Adulto 18–59, Mayor 60+.', 'Defined once and reused across services. E.g.: Age → Child 0–17, Adult 18–59, Senior 60+.')}
            </p>
            <div className="mt-3 space-y-2">
              {groups.map((g) => (
                <div key={g.id} className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{pickName(language, g.name, g.nameEn)}</p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-neutral-400">
                      {g.categories.filter((c) => c.isActive).map((c) => pickName(language, c.name, c.nameEn)).join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" className={ghost} onClick={() => setGroupForm({
                      id: g.id, name: g.name, nameEn: g.nameEn ?? '',
                      categories: g.categories.filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name, nameEn: c.nameEn ?? '' })),
                    })}>{getText('Editar', 'Edit')}</button>
                    {confirmDelete === g.id ? (
                      <button type="button" className="px-2 text-xs font-semibold text-red-600" disabled={busy} onClick={() => deleteGroup(g.id)}>{getText('Confirmar', 'Confirm')}</button>
                    ) : (
                      <button type="button" className="px-2 text-xs font-medium text-red-600" onClick={() => setConfirmDelete(g.id)}>{getText('Quitar', 'Remove')}</button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {groupForm && (
              <div className="mt-3 space-y-2 rounded-xl border border-dashed border-gray-300 p-3 dark:border-neutral-700">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input className={input} maxLength={80} placeholder={getText('Nombre del grupo (ej. Edad)', 'Group name (e.g. Age)')} value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} />
                  <input className={input} maxLength={80} placeholder={getText('En inglés (opcional)', 'In English (optional)')} value={groupForm.nameEn} onChange={(e) => setGroupForm({ ...groupForm, nameEn: e.target.value })} />
                </div>
                {groupForm.categories.map((c, i) => (
                  <div key={c.id ?? `new-${i}`} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <input className={input} maxLength={80} placeholder={getText('Categoría', 'Category')} value={c.name} onChange={(e) => setGroupForm({ ...groupForm, categories: groupForm.categories.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                    <input className={input} maxLength={80} placeholder={getText('En inglés', 'In English')} value={c.nameEn} onChange={(e) => setGroupForm({ ...groupForm, categories: groupForm.categories.map((x, j) => (j === i ? { ...x, nameEn: e.target.value } : x)) })} />
                    <button type="button" className="px-2 text-xs text-red-600" aria-label={getText('Quitar', 'Remove')} onClick={() => setGroupForm({ ...groupForm, categories: groupForm.categories.filter((_, j) => j !== i) })}><X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></button>
                  </div>
                ))}
                <button type="button" className={ghost} onClick={() => setGroupForm({ ...groupForm, categories: [...groupForm.categories, { id: null, name: '', nameEn: '' }] })}>
                  + {getText('Categoría', 'Category')}
                </button>
                <p className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Quitar una categoría que ya se contó la apaga, no borra su historial.', 'Removing a category that was already counted turns it off; its history stays.')}
                </p>
                <div className="flex gap-2">
                  <button type="button" className={primary} disabled={busy || !groupForm.name.trim()} onClick={saveGroup}>{getText('Guardar', 'Save')}</button>
                  <button type="button" className="rounded-lg px-3 py-2 text-sm text-gray-500" onClick={() => setGroupForm(null)}>{getText('Cancelar', 'Cancel')}</button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
