'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { equipApi, ui, type ItemEquipmentSettings, type QualityPlan } from '@/lib/equipment';

// Ajustes de equipo de un producto por serie: garantía al vender, si pide instalación y el plan de Calidad por defecto.
// Si el módulo Equipos está apagado el API responde error y el panel no se muestra.
export function ItemEquipmentSettingsPanel({ slug, itemId }: { slug: string; itemId: string }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [plans, setPlans] = useState<QualityPlan[]>([]);
  const [warranty, setWarranty] = useState('');
  const [install, setInstall] = useState(false);
  const [planId, setPlanId] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = await equipApi<ItemEquipmentSettings>(slug, `inventory-items/${itemId}/equipment`);
        if (!alive) return;
        setWarranty(s.warrantyMonths != null ? String(s.warrantyMonths) : '');
        setInstall(s.requiresInstallation);
        setPlanId(s.defaultQualityPlanId ?? '');
        setAvailable(true);
        equipApi<QualityPlan[]>(slug, 'quality-plans').then((p) => alive && setPlans(p)).catch(() => {});
      } catch {
        if (alive) setAvailable(false);
      }
    })();
    return () => { alive = false; };
  }, [slug, itemId]);

  if (!available) return null;

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const months = warranty.trim() === '' ? null : Math.max(0, Math.min(240, Math.round(Number(warranty) || 0)));
      await equipApi(slug, `inventory-items/${itemId}/equipment`, 'PUT', { warrantyMonths: months, requiresInstallation: install, defaultQualityPlanId: planId || null });
      setMessage(t('Guardado.', 'Saved.'));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-2 rounded-xl border border-gray-200/70 p-3 dark:border-neutral-800">
      <p className="text-sm font-semibold">{t('Como equipo', 'As equipment')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Meses de garantía al vender', 'Warranty months on sale')}
          <input inputMode="numeric" className={`mt-1 ${ui.input}`} value={warranty} onChange={(e) => setWarranty(e.target.value)} />
        </label>
        <label className="text-xs text-gray-500 dark:text-neutral-400">
          {t('Plan de Calidad por defecto', 'Default quality plan')}
          <select className={`mt-1 ${ui.input}`} value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">{t('Ninguno', 'None')}</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.intervalDays ? ` · ${p.intervalDays} ${t('días', 'days')}` : ''}</option>)}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={install} onChange={(e) => setInstall(e.target.checked)} />
        {t('Al venderse o rentarse, crear la orden de instalación', 'On sale or rental, create the installation order')}
      </label>
      <div className="flex items-center gap-3">
        <button type="button" className={ui.secondary} onClick={save} disabled={saving}>{saving ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}</button>
        {message && <span className="text-xs text-gray-500 dark:text-neutral-400">{message}</span>}
      </div>
    </section>
  );
}
