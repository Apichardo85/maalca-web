'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useOpsCanManage } from '../../OpsRoleContext';
import type { OpsAffiliate, OpsNote } from '../../types';
import { MODULE_CATALOG, isModuleRelevant } from '@/lib/module-catalog';
import { AddOnsControl } from './AddOnsControl';
import { BillingExemptControl } from './BillingExemptControl';
import { EditorialImprintControl, LuluControl } from './EditorialImprintControl';

// Mismo catálogo que ModulesContent.tsx (la vitrina del dueño en /space) — un módulo nuevo se
// define una sola vez en src/lib/module-catalog.ts y aparece acá automáticamente, con
// descripción incluida. /ops es admin-only y siempre en español, por eso usa mod.es/descEs
// directo en vez de getText. Por defecto SÍ se filtra por tipo de negocio (igual que la
// vitrina) para no mostrar ruido tipo "Cocina" en un afiliado de Servicios — pero el admin
// puede tocar "Mostrar todos" para ver y prender cualquier token por encima de lo que el
// plan/tipo normalmente daría (override deliberado, no un bug).
// Dashboard/Diseñar/Identidad/Módulos no están acá — siempre visibles en el sidebar, no son
// apagables.
const MODULE_TOKENS = MODULE_CATALOG;

// Corporativo + locales alimentan el cotizador (mínimo corporativo, locales extra). El país y el nivel de
// precio salen del país del negocio; aquí solo se muestran para ver con qué precio se cotiza.
function CorporateControl({ affiliateId }: { affiliateId: string }) {
  const [info, setInfo] = useState<{ isCorporate: boolean; locations: number; country: string | null; tierName: string; monthlyUsd: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try {
      const res = await fetch(`/api/ops/affiliates/${affiliateId}/quote`, { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      setInfo({ isCorporate: d.isCorporate, locations: d.locations, country: d.country, tierName: d.tierName, monthlyUsd: d.monthlyUsd });
    } catch { /* sin datos: no se muestra */ }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [affiliateId]);

  async function save(isCorporate: boolean, locations: number) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${affiliateId}/corporate`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCorporate, locations }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo guardar.');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setBusy(false);
    }
  }

  if (!info) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button
        onClick={() => save(!info.isCorporate, info.locations)}
        disabled={busy}
        aria-pressed={info.isCorporate}
        title="Corporativo: aplica el mínimo corporativo y Soporte 24/7 en la cotización, y le da al negocio los puntos y el tiempo de respuesta del add-on de soporte."
        className={`rounded-full border px-3 py-1.5 font-medium disabled:opacity-50 ${info.isCorporate ? 'border-brand-primary text-brand-primary' : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300'}`}
      >
        {info.isCorporate ? 'Corporativo ✓' : 'Marcar corporativo'}
      </button>
      <label className="flex items-center gap-1 text-gray-600 dark:text-neutral-300">
        Locales
        <input
          type="number" min={1} max={50} value={info.locations} disabled={busy}
          onChange={(e) => setInfo({ ...info, locations: Math.max(1, parseInt(e.target.value) || 1) })}
          onBlur={() => save(info.isCorporate, info.locations)}
          className="w-14 rounded-lg border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1"
        />
      </label>
      <span className="text-gray-500 dark:text-neutral-400">
        País {info.country ?? '—'} · {info.tierName} · ${info.monthlyUsd}/mes
      </span>
      <Link href="/ops/cotizador" className="text-brand-primary underline">Cotizar</Link>
      {err && <span className="text-red-500">{err}</span>}
    </div>
  );
}

export function NegocioDetail({
  initialAffiliate,
  initialNotes,
}: {
  initialAffiliate: OpsAffiliate;
  initialNotes: OpsNote[];
}) {
  const router = useRouter();
  const canManage = useOpsCanManage();
  const [a, setA] = useState(initialAffiliate);
  const [notes, setNotes] = useState(initialNotes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [selectedModules, setSelectedModules] = useState<Set<string>>(
    new Set(initialAffiliate.modulosSeleccionados ?? initialAffiliate.modulosActivos ?? []),
  );
  const [savingCortesia, setSavingCortesia] = useState(false);
  const [savingModules, setSavingModules] = useState(false);
  const [modulesDirty, setModulesDirty] = useState(false);
  const [showAllModules, setShowAllModules] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(initialAffiliate.plan);
  const [savingPlan, setSavingPlan] = useState(false);
  const [trialAction, setTrialAction] = useState<'extend' | 'expireNow' | 'clearOverride' | null>(null);
  const [trialResult, setTrialResult] = useState<{ trialOverrideEndsAt: string | null; isTrialExpired: boolean } | null>(null);
  const [selectedBusinessType, setSelectedBusinessType] = useState(initialAffiliate.businessType);
  const [savingBusinessType, setSavingBusinessType] = useState(false);

  const businessTypeKey = (a.businessType ?? '').toLowerCase();
  const visibleModules = showAllModules
    ? MODULE_TOKENS
    : MODULE_TOKENS.filter((mod) => isModuleRelevant(mod, businessTypeKey));
  const hiddenCount = MODULE_TOKENS.length - visibleModules.length;

  function toggleModule(token: string) {
    setSelectedModules((prev) => {
      const next = new Set(prev);
      if (next.has(token)) next.delete(token);
      else next.add(token);
      return next;
    });
    setModulesDirty(true);
  }

  async function saveModules() {
    setSavingModules(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/modules`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modules: Array.from(selectedModules) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudieron guardar los módulos.');
      setA(data);
      setSelectedModules(new Set(data.modulosSeleccionados ?? data.modulosActivos ?? []));
      setModulesDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setSavingModules(false);
    }
  }

  // Cortesías: módulos que el negocio ve aunque su plan no los incluya. "*" = todo lo prendido.
  async function saveCortesia(next: string[]) {
    setSavingCortesia(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/modules-cortesia`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modules: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudieron guardar las cortesías.');
      setA(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setSavingCortesia(false);
    }
  }

  function toggleCortesia(token: string) {
    const current = new Set(a.modulosCortesia ?? []);
    if (current.has(token)) current.delete(token);
    else current.add(token);
    saveCortesia(Array.from(current));
  }

  async function setStatus(patch: { published?: boolean; active?: boolean; isFeatured?: boolean; isPlatformDemo?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo actualizar el negocio.');
      setA(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setBusy(false);
    }
  }

  async function setScreensOnly(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/screens-only`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screensOnly: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo cambiar el modo Solo pantallas.');
      setA(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setBusy(false);
    }
  }

  async function savePlan(nextPlan: string) {
    const prevPlan = selectedPlan;
    setSelectedPlan(nextPlan);
    setSavingPlan(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/plan`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: nextPlan }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo cambiar el tier.');
      setA(data);
      setSelectedPlan(data.plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
      setSelectedPlan(prevPlan);
    } finally {
      setSavingPlan(false);
    }
  }

  async function manageTrial(action: 'extend' | 'expireNow' | 'clearOverride') {
    setTrialAction(action);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/trial`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'extend' ? { action, days: 30 } : { action }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo actualizar el trial.');
      setTrialResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      setTrialAction(null);
    }
  }

  async function saveBusinessType(next: string) {
    const prev = selectedBusinessType;
    setSelectedBusinessType(next);
    setSavingBusinessType(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/business-type`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessType: next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo cambiar el tipo de negocio.');
      setA(data);
      setSelectedBusinessType(data.businessType);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
      setSelectedBusinessType(prev);
    } finally {
      setSavingBusinessType(false);
    }
  }

  async function impersonate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/ops/impersonate/${a.id}`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? 'No se pudo entrar como soporte.');
      router.push(`/space/${a.slug}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo salió mal.');
      setBusy(false);
    }
  }

  async function addNote() {
    if (!noteText.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/ops/affiliates/${a.id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: noteText }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        setNotes((prev) => [data, ...prev]);
        setNoteText('');
      }
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <Link href="/ops/negocios" className="text-xs font-medium text-gray-400 hover:text-gray-600 dark:hover:text-neutral-300">
          ← Negocios
        </Link>
        <Link href={`/ops/negocios/${a.id}/marca`} className="text-xs font-medium text-brand-primary hover:underline">
          Marca y marketing →
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">{a.name}</h2>
          <div className="flex items-center gap-1.5 text-sm text-gray-400 dark:text-neutral-500">
            <span>/{a.slug} ·</span>
            {canManage ? (
              <select
                value={selectedBusinessType}
                disabled={savingBusinessType}
                onChange={(e) => saveBusinessType(e.target.value)}
                title="Corrige el rubro si se eligió mal en el onboarding — solo afecta la plantilla pública."
                className="rounded-md border border-gray-200 dark:border-neutral-700 bg-transparent px-1 py-0.5 text-sm text-gray-500 dark:text-neutral-400 disabled:opacity-50"
              >
                <option value="Restaurant">Restaurant</option>
                <option value="Barber">Barber</option>
                <option value="Service">Service</option>
                <option value="Retail">Retail</option>
                <option value="Community">Community</option>
                <option value="Dealer">Dealer (Autoventa)</option>
                <option value="Creator">Creator (Autor)</option>
                <option value="Publisher">Publisher (Sello editorial)</option>
                <option value="Embarque">Embarque (Envíos)</option>
              </select>
            ) : (
              <span>{a.businessType}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {canManage && (
            <>
              <button
                onClick={() => setStatus({ published: !a.published })}
                disabled={busy}
                className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
              >
                {a.published ? 'Despublicar' : 'Publicar'}
              </button>
              <button
                onClick={() => setStatus({ active: !a.isActive })}
                disabled={busy}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                  a.isActive
                    ? 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-red-400 hover:text-red-500'
                    : 'border-yellow-400 text-yellow-600 dark:text-yellow-400'
                }`}
              >
                {a.isActive ? 'Pausar' : 'Reactivar'}
              </button>
              <button
                onClick={() => setScreensOnly(!a.screensOnly)}
                disabled={busy}
                aria-pressed={!!a.screensOnly}
                title="Solo pantallas: no se cobra el setup de $150 al pagar; el Kit de pantalla cubre ese trabajo."
                className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                  a.screensOnly
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-gray-400'
                }`}
              >
                {a.screensOnly ? 'Solo pantallas · sin setup ✓' : 'Solo pantallas (sin setup)'}
              </button>
              {canManage && <CorporateControl affiliateId={a.id} />}
              {canManage && businessTypeKey === 'publisher' && <EditorialImprintControl affiliateId={a.id} />}
              {canManage && businessTypeKey === 'publisher' && <LuluControl />}
              <button
                onClick={() => setStatus({ isFeatured: !a.isFeatured })}
                disabled={busy}
                aria-pressed={!!a.isFeatured}
                title="Destacado: aparece en maalca.com/casos con su marca viva (logo, colores y portada)."
                className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                  a.isFeatured
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-gray-400'
                }`}
              >
                {a.isFeatured ? 'Destacado en casos ★' : 'Destacar en casos'}
              </button>
              <button
                onClick={() => setStatus({ isPlatformDemo: !a.isPlatformDemo })}
                disabled={busy}
                aria-pressed={!!a.isPlatformDemo}
                title="Espacio demo de MaalCa: se puede elegir en /ops/sitio para el botón «Ver demo en vivo» de su tipo de negocio. Nunca marques un cliente real."
                className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                  a.isPlatformDemo
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-gray-300 dark:border-neutral-700 text-gray-600 dark:text-neutral-300 hover:border-gray-400'
                }`}
              >
                {a.isPlatformDemo ? 'Espacio demo de MaalCa ✓' : 'Marcar como espacio demo'}
              </button>
            </>
          )}
          <button
            onClick={impersonate}
            disabled={busy}
            className="rounded-full bg-brand-primary px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            Entrar como soporte
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <p className="text-xs text-gray-400 dark:text-neutral-500">Plan</p>
          {canManage ? (
            <select
              value={selectedPlan}
              disabled={savingPlan}
              onChange={(e) => savePlan(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-200 dark:border-neutral-700 bg-transparent text-sm font-semibold disabled:opacity-50"
            >
              <option value="Free">Starter</option>
              <option value="Entrepreneur">Growth</option>
              <option value="Enterprise">Professional</option>
            </select>
          ) : (
            <p className="mt-1 text-sm font-semibold">{a.plan}</p>
          )}
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <p className="text-xs text-gray-400 dark:text-neutral-500">Estado de pago</p>
          <p className="mt-1 text-sm font-semibold">{a.planStatus}</p>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <p className="text-xs text-gray-400 dark:text-neutral-500">Pedidos 30d</p>
          <p className="mt-1 text-sm font-semibold">{a.ordersLast30Days}</p>
        </div>
        <div className="rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <p className="text-xs text-gray-400 dark:text-neutral-500">Creado</p>
          <p className="mt-1 text-sm font-semibold">{new Date(a.createdAt).toLocaleDateString()}</p>
        </div>
      </div>

      {canManage && (
        <div className="mt-4 rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3">
          <p className="text-xs text-gray-400 dark:text-neutral-500">
            Trial (Free) — manejo manual, independiente de Stripe
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              onClick={() => manageTrial('extend')}
              disabled={trialAction !== null}
              className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
            >
              {trialAction === 'extend' ? 'Extendiendo…' : 'Extender 30 días'}
            </button>
            <button
              onClick={() => manageTrial('expireNow')}
              disabled={trialAction !== null}
              className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-red-400 hover:text-red-500 disabled:opacity-50"
            >
              {trialAction === 'expireNow' ? 'Forzando…' : 'Forzar vencimiento'}
            </button>
            <button
              onClick={() => manageTrial('clearOverride')}
              disabled={trialAction !== null}
              className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-gray-400 disabled:opacity-50"
            >
              {trialAction === 'clearOverride' ? 'Quitando…' : 'Quitar override'}
            </button>
          </div>
          {trialResult && (
            <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
              {trialResult.trialOverrideEndsAt
                ? `Override activo hasta ${new Date(trialResult.trialOverrideEndsAt).toLocaleString()}`
                : 'Sin override — usa el cálculo normal (30 días desde la creación).'}{' '}
              · {trialResult.isTrialExpired ? 'Trial vencido' : 'Trial activo'}
            </p>
          )}
        </div>
      )}

      {a.alerts.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {a.alerts.map((alert) => (
            <span
              key={alert}
              className="inline-block rounded-full bg-yellow-100 dark:bg-yellow-900/30 px-2.5 py-1 text-xs font-medium text-yellow-700 dark:text-yellow-400"
            >
              {alert}
            </span>
          ))}
        </div>
      )}

      <div className="mt-8">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-neutral-300">Módulos</h3>
          {canManage && modulesDirty && (
            <button
              onClick={saveModules}
              disabled={savingModules}
              className="rounded-full bg-brand-primary px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {savingModules ? 'Guardando…' : 'Guardar cambios'}
            </button>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-400 dark:text-neutral-500">
            Lo prendido para este negocio. Lo que de verdad ve = prendido ∩ su plan
            ({a.effectiveTier ?? '—'}) ∪ cortesías. Un módulo prendido que el plan no incluye sale con candado.
          </p>
          <button
            type="button"
            onClick={() => setShowAllModules((v) => !v)}
            className="shrink-0 text-xs font-medium text-gray-500 dark:text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-brand-primary"
          >
            {showAllModules
              ? 'Mostrar solo relevantes'
              : `Mostrar todos los módulos${hiddenCount > 0 ? ` (+${hiddenCount})` : ''}`}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {visibleModules.map((mod) => {
            const active = selectedModules.has(mod.token);
            return (
              <button
                key={mod.token}
                type="button"
                disabled={!canManage}
                onClick={() => toggleModule(mod.token)}
                title={mod.descEs}
                className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                    : 'border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-gray-500 dark:text-neutral-400'
                }`}
              >
                <span className="text-base">{mod.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block">{mod.es}</span>
                  <span className="mt-0.5 block truncate text-[10px] font-normal opacity-70">{mod.descEs}</span>
                </span>
                {active && !(a.modulosActivos ?? []).includes(mod.token) && (
                  <span className="shrink-0 text-[10px]" title="Prendido, pero su plan no lo incluye">🔒</span>
                )}
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${active ? 'bg-brand-primary' : 'bg-gray-300 dark:bg-neutral-700'}`} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-neutral-300">Cortesías</h3>
        <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
          Módulos regalados por encima del plan. &quot;Todo lo prendido&quot; protege a clientes de antes de los
          planes por módulo.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(() => {
            const cortesia = new Set(a.modulosCortesia ?? []);
            const all = cortesia.has('*');
            const chip = (on: boolean) =>
              `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                on
                  ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                  : 'border-gray-300 dark:border-neutral-700 text-gray-500 dark:text-neutral-400'
              }`;
            return (
              <>
                <button
                  type="button"
                  disabled={!canManage || savingCortesia}
                  onClick={() => saveCortesia(all ? [] : ['*'])}
                  className={chip(all)}
                >
                  {all ? 'Todo lo prendido ✓' : 'Todo lo prendido'}
                </button>
                {!all &&
                  MODULE_TOKENS.filter((mod) => isModuleRelevant(mod, businessTypeKey)).map((mod) => (
                    <button
                      key={mod.token}
                      type="button"
                      disabled={!canManage || savingCortesia}
                      onClick={() => toggleCortesia(mod.token)}
                      className={chip(cortesia.has(mod.token))}
                    >
                      {mod.icon} {mod.es}
                    </button>
                  ))}
              </>
            );
          })()}
        </div>
      </div>

      {canManage && (
        <BillingExemptControl
          affiliate={a}
          onChange={(next) => {
            setA(next);
            setSelectedPlan(next.plan);
          }}
        />
      )}

      {canManage && <AddOnsControl affiliateId={a.id} />}

      <div className="mt-8">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-neutral-300">Notas CRM</h3>
        <div className="mt-2 rounded-xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
          <div className="flex gap-2">
            <input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Nueva nota…"
              className="flex-1 rounded-md border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              onKeyDown={(e) => e.key === 'Enter' && addNote()}
            />
            <button
              onClick={addNote}
              disabled={savingNote || !noteText.trim()}
              className="rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Agregar
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {notes.length === 0 && (
              <p className="text-sm text-gray-400 dark:text-neutral-500">Sin notas todavía.</p>
            )}
            {notes.map((n) => (
              <div key={n.id} className="border-b border-gray-100 dark:border-neutral-800/60 pb-3 last:border-0 last:pb-0">
                <p className="text-sm text-gray-700 dark:text-neutral-200">{n.text}</p>
                <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                  {n.authorEmail} · {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
