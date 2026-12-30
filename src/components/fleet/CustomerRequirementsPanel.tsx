'use client';

// Lo que pide el cliente a quien lo atiende (R3 de Rutas y flota): habilidades del catálogo, para todo el cliente o
// para una sede. La ruta avisa si su tripulación no lo cubre; la de sede solo cuenta en paradas de servicio de esa sede.
// Sin habilidades en el catálogo el panel no se muestra: no hay nada que marcar.
import { useCallback, useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { equipApi, ui, type CustomerSite } from '@/lib/equipment';
import type { CustomerRequirement, Skill } from '@/lib/fleet';

type Pick = { skillId: string; customerSiteId: string | null };
const keyOf = (p: Pick) => `${p.skillId}:${p.customerSiteId ?? ''}`;

export function CustomerRequirementsPanel({ slug, customerId }: { slug: string; customerId: string }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/api/space/${slug}/fleet`;
  const [skills, setSkills] = useState<Skill[]>([]);
  const [sites, setSites] = useState<CustomerSite[]>([]);
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [scope, setScope] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sk, req] = await Promise.all([
        fetch(`${base}/skills`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
        fetch(`${base}/customers/${customerId}/requirements`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
      ]);
      setSkills(Array.isArray(sk) ? sk.filter((s: Skill) => s.isActive) : []);
      setPicks(Array.isArray(req) ? (req as CustomerRequirement[]).map((r) => ({ skillId: r.skillId, customerSiteId: r.customerSiteId })) : []);
    } catch {
      setPicks([]);
    }
    try {
      setSites((await equipApi<CustomerSite[]>(slug, `customers/${customerId}/sites`)).filter((s) => s.isActive !== false));
    } catch {
      setSites([]);
    }
  }, [base, customerId, slug]);

  useEffect(() => {
    setPicks(null);
    void load();
  }, [load]);

  if (skills.length === 0 || picks === null) return null;

  const siteId = scope || null;
  const has = (skillId: string) => picks.some((p) => p.skillId === skillId && p.customerSiteId === siteId);

  async function toggle(skillId: string) {
    if (!picks) return;
    const p = { skillId, customerSiteId: siteId };
    const next = has(skillId) ? picks.filter((x) => keyOf(x) !== keyOf(p)) : [...picks, p];
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${base}/customers/${customerId}/requirements`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requirements: next }),
      });
      if (!res.ok) throw new Error();
      setPicks(next);
    } catch {
      setError(t('No se pudo guardar.', "Couldn't save."));
    } finally {
      setBusy(false);
    }
  }

  const label = (s: Skill) => (language === 'en' && s.nameEn) || s.name;

  return (
    <section className={`${ui.card} mt-4`}>
      <h3 className="text-sm font-semibold">{t('Lo que pide a quien lo atiende', 'What it asks of whoever serves it')}</h3>
      <p className={`${ui.muted} mt-1`}>
        {t(
          'Si la ruta no lleva a alguien con esto, te avisa y sugiere a quién agregar.',
          'If the route has nobody with this, you get a notice and a suggestion of whom to add.',
        )}
      </p>
      {sites.length > 0 && (
        <select className={`${ui.input} mt-2`} aria-label={t('Aplica a', 'Applies to')} value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="">{t('Todo el cliente', 'The whole customer')}</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{t('Solo la sede', 'Only the site')}: {s.name}</option>
          ))}
        </select>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {skills.map((s) => (
          <button key={s.id} type="button" disabled={busy} aria-pressed={has(s.id)} onClick={() => toggle(s.id)} className={has(s.id) ? ui.chipOn : ui.chip}>
            {label(s)}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </section>
  );
}
