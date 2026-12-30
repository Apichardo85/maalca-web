'use client';

// Habilidades (R3 de Rutas y flota): el catálogo del negocio (certificación de equipos médicos, manejo de gas, pase
// a zona franca…) y quién del equipo tiene cada una. Lo que pide cada cliente se marca en su ficha de Clientes; la
// ruta avisa si su tripulación no lo cubre y sugiere a quién agregar.
import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { readApiError } from '@/lib/receivables';
import type { DriverOption } from '@/lib/delivery';
import type { Skill } from '@/lib/fleet';

interface Props {
  slug: string;
  drivers: DriverOption[];
  notify: { success: (m: string) => void; error: (m: string) => void };
}

export function SkillsTab({ slug, drivers, notify }: Props) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const base = `/api/space/${slug}/fleet`;
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [form, setForm] = useState<{ id: string | null; name: string; nameEn: string; isActive: boolean } | null>(null);
  const [member, setMember] = useState('');
  const [memberSkills, setMemberSkills] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const input = 'w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm';
  const outlineBtn = 'rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-semibold';
  const label = (s: Skill) => (language === 'en' && s.nameEn) || s.name;

  async function loadSkills() {
    try {
      const res = await fetch(`${base}/skills`, { cache: 'no-store' });
      setSkills(res.ok ? await res.json() : []);
    } catch {
      setSkills([]);
    }
  }

  useEffect(() => {
    void loadSkills();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!member) {
      setMemberSkills(null);
      return;
    }
    setMemberSkills(null);
    fetch(`${base}/team/${member}/skills`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Skill[]) => setMemberSkills(Array.isArray(list) ? list.map((s) => s.id) : []))
      .catch(() => setMemberSkills([]));
  }, [base, member]);

  async function saveSkill() {
    if (!form || !form.name.trim()) {
      notify.error(t('Escribe el nombre de la habilidad.', 'Enter the skill name.'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(form.id ? `${base}/skills/${form.id}` : `${base}/skills`, {
        method: form.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name.trim(), nameEn: form.nameEn.trim() || null, isActive: form.isActive }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar.', "Couldn't save.")));
        return;
      }
      setForm(null);
      await loadSkills();
    } catch {
      notify.error(t('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function toggleMemberSkill(skillId: string) {
    if (!memberSkills) return;
    const next = memberSkills.includes(skillId) ? memberSkills.filter((x) => x !== skillId) : [...memberSkills, skillId];
    setBusy(true);
    try {
      const res = await fetch(`${base}/team/${member}/skills`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skillIds: next }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, t('No se pudo guardar.', "Couldn't save.")));
        return;
      }
      setMemberSkills(next);
    } catch {
      notify.error(t('Sin conexión. Intenta de nuevo.', 'No connection. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const active = (skills ?? []).filter((s) => s.isActive);

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('Habilidades del negocio', 'Business skills')}</h2>
          {!form && (
            <button type="button" onClick={() => setForm({ id: null, name: '', nameEn: '', isActive: true })} className={outlineBtn}>
              {t('Nueva habilidad', 'New skill')}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
          {t(
            'Lo que alguien del equipo debe tener para atender a ciertos clientes. En Clientes marcas cuáles pide cada uno (o cada sede).',
            'What someone on the team must have to serve certain customers. In Customers you mark which ones each customer (or site) asks for.',
          )}
        </p>
        {form && (
          <div className="mt-2 space-y-2 rounded-xl border border-gray-200 p-3 dark:border-neutral-800">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={input} placeholder={t('Nombre (español)', 'Name (Spanish)')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className={input} placeholder={t('Nombre en inglés (opcional)', 'Name in English (optional)')} value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
            </div>
            {form.id && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                {t('Activa', 'Active')}
              </label>
            )}
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => setForm(null)} className={outlineBtn}>{t('Cancelar', 'Cancel')}</button>
              <button type="button" disabled={busy} onClick={saveSkill} className="rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}>
                {t('Guardar', 'Save')}
              </button>
            </div>
          </div>
        )}
        {skills === null ? (
          <p className="mt-2 text-xs text-gray-500">{t('Cargando…', 'Loading…')}</p>
        ) : skills.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500 dark:text-neutral-400">{t('Todavía no hay habilidades.', 'No skills yet.')}</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {skills.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setForm({ id: s.id, name: s.name, nameEn: s.nameEn ?? '', isActive: s.isActive })}
                  className={`rounded-full border px-3 py-1 text-xs ${s.isActive ? 'border-gray-300 dark:border-neutral-700' : 'border-dashed border-gray-300 text-gray-400 dark:border-neutral-700'}`}
                >
                  {label(s)}{!s.isActive && ` (${t('inactiva', 'inactive')})`}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-base font-semibold">{t('Quién tiene cada una', 'Who has each one')}</h2>
        <select className={`${input} mt-2`} aria-label={t('Miembro del equipo', 'Team member')} value={member} onChange={(e) => setMember(e.target.value)}>
          <option value="">{t('Elige a alguien del equipo…', 'Pick someone from the team…')}</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        {member && (
          memberSkills === null ? (
            <p className="mt-2 text-xs text-gray-500">{t('Cargando…', 'Loading…')}</p>
          ) : active.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500 dark:text-neutral-400">{t('Crea primero una habilidad.', 'Create a skill first.')}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {active.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" disabled={busy} checked={memberSkills.includes(s.id)} onChange={() => toggleMemberSkill(s.id)} />
                    {label(s)}
                  </label>
                </li>
              ))}
            </ul>
          )
        )}
      </section>
    </div>
  );
}
