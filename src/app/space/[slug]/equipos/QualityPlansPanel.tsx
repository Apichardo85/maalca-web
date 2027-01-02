'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { Modal } from '@/components/ui/Modal';
import { equipApi, rangeLabel, ui, type QualityPlan } from '@/lib/equipment';
import { buttonClasses } from '@/components/ds/Button';

interface ParamDraft {
  key: number;
  id: string | null;
  name: string;
  nameEn: string;
  unit: string;
  kind: 'number' | 'check';
  min: string;
  max: string;
  isRequired: boolean;
}

let nextKey = 1;

// Planes de Calidad: qué se mide y cada cuánto. Un plan se pone por defecto en el producto (Inventario → la ficha del
// producto por serie) o como plan propio de un equipo; las órdenes preventivas nacen de aquí.
export function QualityPlansPanel({ slug, canManage }: { slug: string; canManage: boolean }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [plans, setPlans] = useState<QualityPlan[]>([]);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<QualityPlan | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPlans(await equipApi<QualityPlan[]>(slug, `quality-plans${showInactive ? '?includeInactive=true' : ''}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [slug, showInactive]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          {t('Ver inactivos', 'Show inactive')}
        </label>
        {canManage && <button type="button" className={ui.primary} onClick={() => setEditing('new')}>+ {t('Nuevo plan', 'New plan')}</button>}
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {plans.length === 0 && (
        <div className={ui.card}>
          <p className="text-sm">{t('Aún no hay planes.', 'No plans yet.')}</p>
          <p className={ui.muted}>{t('Ejemplo: "Preventivo cada 90 días" con temperatura, presión y alarma.', 'Example: "Preventive every 90 days" with temperature, pressure and alarm.')}</p>
        </div>
      )}
      {plans.map((p) => (
        <button key={p.id} type="button" disabled={!canManage} className={`${ui.card} block w-full text-left`} onClick={() => setEditing(p)}>
          <p className="font-semibold">{language === 'en' && p.nameEn ? p.nameEn : p.name}{!p.isActive ? ` · ${t('inactivo', 'inactive')}` : ''}{p.isDemo ? ' · demo' : ''}</p>
          <p className={ui.muted}>
            {p.intervalDays ? t(`Cada ${p.intervalDays} días`, `Every ${p.intervalDays} days`) : t('Sin repetición', 'No repetition')}
            {p.inventoryItemName ? ` · ${p.inventoryItemName}` : ''}
          </p>
          {p.parameters.length > 0 && (
            <p className={`${ui.muted} mt-1`}>{p.parameters.map((x) => `${language === 'en' && x.nameEn ? x.nameEn : x.name} (${rangeLabel(x, language)})`).join(' · ')}</p>
          )}
        </button>
      ))}
      {editing && <PlanModal slug={slug} plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

function PlanModal({ slug, plan, onClose, onSaved }: { slug: string; plan: QualityPlan | null; onClose: () => void; onSaved: () => void }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [name, setName] = useState(plan?.name ?? '');
  const [nameEn, setNameEn] = useState(plan?.nameEn ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [intervalDays, setIntervalDays] = useState(plan?.intervalDays ? String(plan.intervalDays) : '');
  const [isPublic, setIsPublic] = useState(plan?.isPublic ?? false);
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [params, setParams] = useState<ParamDraft[]>(
    (plan?.parameters ?? []).map((p) => ({
      key: nextKey++, id: p.id, name: p.name, nameEn: p.nameEn ?? '', unit: p.unit ?? '', kind: p.kind,
      min: p.min != null ? String(p.min) : '', max: p.max != null ? String(p.max) : '', isRequired: p.isRequired,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));
  const set = (key: number, patch: Partial<ParamDraft>) => setParams((all) => all.map((p) => (p.key === key ? { ...p, ...patch } : p)));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = {
        name, nameEn: nameEn || undefined, description: description || undefined, intervalDays: num(intervalDays), isPublic, isActive,
      };
      const saved = plan
        ? await equipApi<QualityPlan>(slug, `quality-plans/${plan.id}`, 'PUT', body)
        : await equipApi<QualityPlan>(slug, 'quality-plans', 'POST', body);
      await equipApi(slug, `quality-plans/${saved.id}/parameters`, 'PUT', params.filter((p) => p.name.trim()).map((p) => ({
        id: p.id, name: p.name.trim(), nameEn: p.nameEn || undefined, unit: p.unit || undefined, kind: p.kind,
        min: p.kind === 'number' ? num(p.min) : undefined, max: p.kind === 'number' ? num(p.max) : undefined, isRequired: p.isRequired,
      })));
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={plan ? t('Editar plan', 'Edit plan') : t('Nuevo plan', 'New plan')} size="lg">
      <div className="space-y-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={ui.label}>{t('Nombre', 'Name')}</label>
            <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Nombre en inglés (opcional)', 'Name in English (optional)')}</label>
            <input className={ui.input} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </div>
          <div>
            <label className={ui.label}>{t('Cada cuántos días (vacío = sin repetición)', 'Every how many days (empty = no repetition)')}</label>
            <input inputMode="numeric" className={ui.input} value={intervalDays} onChange={(e) => setIntervalDays(e.target.value)} />
          </div>
          <div className="flex flex-col justify-end gap-1">
            <label className="flex items-center gap-2"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />{t('Activo', 'Active')}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />{t('Sus inspecciones pueden ser públicas', 'Its inspections can be public')}</label>
          </div>
        </div>
        <div>
          <label className={ui.label}>{t('Descripción', 'Description')}</label>
          <textarea className={ui.input} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="flex items-center justify-between">
          <h4 className="font-semibold">{t('Qué se mide', 'What is measured')}</h4>
          <button type="button" className={buttonClasses('secondary', 'sm')} onClick={() => setParams((p) => [...p, { key: nextKey++, id: null, name: '', nameEn: '', unit: '', kind: 'number', min: '', max: '', isRequired: true }])}>+ {t('Parámetro', 'Parameter')}</button>
        </div>
        {params.length === 0 && <p className={ui.muted}>{t('Sin parámetros: la inspección solo registra el resultado.', 'No parameters: the inspection only records the result.')}</p>}
        <div className="space-y-2">
          {params.map((p) => (
            <div key={p.key} className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 p-2 dark:border-neutral-800 sm:grid-cols-6">
              <input className={`${ui.input} col-span-2`} placeholder={t('Nombre', 'Name')} value={p.name} onChange={(e) => set(p.key, { name: e.target.value })} />
              <select className={ui.input} value={p.kind} onChange={(e) => set(p.key, { kind: e.target.value as 'number' | 'check' })}>
                <option value="number">{t('Número', 'Number')}</option>
                <option value="check">{t('Sí / No', 'Yes / No')}</option>
              </select>
              {p.kind === 'number' ? (
                <>
                  <input className={ui.input} placeholder={t('Mín.', 'Min')} inputMode="decimal" value={p.min} onChange={(e) => set(p.key, { min: e.target.value })} />
                  <input className={ui.input} placeholder={t('Máx.', 'Max')} inputMode="decimal" value={p.max} onChange={(e) => set(p.key, { max: e.target.value })} />
                  <input className={ui.input} placeholder={t('Unidad', 'Unit')} value={p.unit} onChange={(e) => set(p.key, { unit: e.target.value })} />
                </>
              ) : <span className={`${ui.muted} col-span-1 self-center sm:col-span-3`}>{t('Cumple cuando la respuesta es sí.', 'Passes when the answer is yes.')}</span>}
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={p.isRequired} onChange={(e) => set(p.key, { isRequired: e.target.checked })} />{t('Obligatorio', 'Required')}</label>
              <button type="button" className="text-left text-xs text-gray-500 underline" onClick={() => setParams((all) => all.filter((x) => x.key !== p.key))}>{t('Quitar', 'Remove')}</button>
            </div>
          ))}
        </div>
        {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={ui.secondary} onClick={onClose}>{t('Cancelar', 'Cancel')}</button>
          <button type="button" className={ui.primary} onClick={save} disabled={saving || !name.trim()}>{saving ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}</button>
        </div>
      </div>
    </Modal>
  );
}
